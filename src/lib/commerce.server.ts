import { VETO_PLANS, type NowPayment, type VetoPlanId } from "@/lib/nowpayments.server";

function config() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key };
}

async function adminFetch(path: string, init?: RequestInit) {
  const { url, key } = config();
  if (!url || !key) throw new Error("SUPABASE_SERVER_ENV_MISSING");
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
}

function sameAmount(left: number, right: number) {
  return Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= 1e-8;
}

export async function grantFinishedNowPaymentEntitlement(payment: NowPayment) {
  const orderId = String(payment.order_id || "").trim();
  const paymentId = String(payment.payment_id || "").trim();
  if (!orderId || !paymentId) throw new Error("PAYMENT_PROVIDER_IDENTIFIERS_MISSING");
  if (String(payment.payment_status || "").toLowerCase() !== "finished") {
    return { granted: false as const, reason: "PAYMENT_NOT_FINISHED" };
  }

  const query = `veto_payment_orders?order_id=eq.${encodeURIComponent(orderId)}&select=order_id,user_id,plan_id,payment_status,provider_payment_id,price_amount,price_currency,pay_currency&limit=1`;
  const response = await adminFetch(query);
  if (!response.ok) throw new Error(`PAYMENT_ORDER_READ_FAILED:${response.status}`);
  const rows = await response.json() as Array<{
    order_id: string;
    user_id: string | null;
    plan_id: string;
    payment_status: string;
    provider_payment_id: string | null;
    price_amount: number;
    price_currency: string;
    pay_currency: string | null;
  }>;
  const order = rows[0];
  if (!order) throw new Error("PAYMENT_ORDER_NOT_FOUND");
  if (order.payment_status !== "finished") return { granted: false as const, reason: "PAYMENT_NOT_FINISHED" };
  if (!order.user_id) return { granted: false as const, reason: "ORDER_HAS_NO_USER" };
  if (!(order.plan_id in VETO_PLANS)) throw new Error("UNKNOWN_PLAN_ON_ORDER");
  if (String(order.provider_payment_id || "") !== paymentId) throw new Error("PAYMENT_PROVIDER_ID_MISMATCH");

  const plan = VETO_PLANS[order.plan_id as VetoPlanId];
  const providerPrice = Number(payment.price_amount);
  const storedPrice = Number(order.price_amount);
  if (!sameAmount(storedPrice, plan.priceUsd) || !sameAmount(providerPrice, plan.priceUsd)) {
    throw new Error("PAYMENT_AMOUNT_MISMATCH");
  }
  if (String(order.price_currency || "").toLowerCase() !== "usd" || String(payment.price_currency || "").toLowerCase() !== "usd") {
    throw new Error("PAYMENT_PRICE_CURRENCY_MISMATCH");
  }
  if (order.pay_currency && payment.pay_currency && order.pay_currency.toLowerCase() !== payment.pay_currency.toLowerCase()) {
    throw new Error("PAYMENT_PAY_CURRENCY_MISMATCH");
  }

  const startsAt = new Date();
  const expiresAt = new Date(startsAt.getTime() + plan.entitlementDays * 86_400_000);
  const insert = await adminFetch("veto_entitlements?on_conflict=user_id,source_order_id", {
    method: "POST",
    headers: { prefer: "return=minimal,resolution=merge-duplicates" },
    body: JSON.stringify({
      user_id: order.user_id,
      plan_id: order.plan_id,
      source_provider: "NOWPAYMENTS",
      source_order_id: order.order_id,
      starts_at: startsAt.toISOString(),
      expires_at: expiresAt.toISOString(),
      status: "active",
    }),
  });
  if (!insert.ok) throw new Error(`ENTITLEMENT_WRITE_FAILED:${insert.status}:${await insert.text()}`);
  return { granted: true as const, expiresAt: expiresAt.toISOString() };
}

export async function revokeNowPaymentEntitlement(orderId: string) {
  const response = await adminFetch(`veto_entitlements?source_order_id=eq.${encodeURIComponent(orderId)}&status=eq.active`, {
    method: "PATCH",
    headers: { prefer: "return=minimal" },
    body: JSON.stringify({ status: "revoked" }),
  });
  if (!response.ok) throw new Error(`ENTITLEMENT_REVOKE_FAILED:${response.status}:${await response.text()}`);
  return { revoked: true as const };
}

export async function getActiveEntitlements(userId: string) {
  const now = new Date().toISOString();
  const response = await adminFetch(`veto_entitlements?user_id=eq.${encodeURIComponent(userId)}&status=eq.active&expires_at=gt.${encodeURIComponent(now)}&select=plan_id,expires_at,source_provider&order=expires_at.desc`);
  if (!response.ok) throw new Error(`ENTITLEMENT_READ_FAILED:${response.status}`);
  return response.json() as Promise<Array<{ plan_id: string; expires_at: string; source_provider: string }>>;
}
