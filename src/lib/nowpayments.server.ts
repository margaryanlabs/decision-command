import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const API_BASE = "https://api.nowpayments.io/v1";

export const VETO_PLANS = {
  pro_monthly: { id: "pro_monthly", priceUsd: 99, entitlementDays: 30, label: "VETO PRO — 30 days" },
} as const;

export type VetoPlanId = keyof typeof VETO_PLANS;

export type NowPayment = {
  payment_id: string | number;
  payment_status: string;
  pay_address?: string;
  price_amount: number;
  price_currency: string;
  pay_amount?: number;
  pay_currency?: string;
  order_id?: string;
  order_description?: string;
  expiration_estimate_date?: string;
};

function apiKey() {
  return (process.env.NOWPAYMENTS_API_KEY || "").trim();
}

function ipnSecret() {
  return (process.env.NOWPAYMENTS_IPN_SECRET || "").trim();
}

export function nowPaymentsConfigured() {
  return Boolean(apiKey());
}

/** Explicit launch gate. Setting API credentials alone must never turn on
 * real customer charges before the merchant/IPN sandbox rehearsal succeeds. */
export function institutionalPaymentsAllowed(): boolean {
  // Charts has its own Supabase Auth, order ledger and future merchant.
  // A misconfigured shared build must NEVER charge the institutional $99 plan.
  const chartsBundle = typeof import.meta.env !== "undefined"
    && import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"] === "true";
  return !chartsBundle && process.env["VITE_VETO_CHARTS_PRODUCT_SITE"] !== "true"
    && process.env["VETO_CHARTS_PRODUCT_SITE"] !== "true";
}

export function vetoPaymentsEnabled() {
  return institutionalPaymentsAllowed()
    && process.env["VETO_PAYMENTS_ENABLED"] === "true";
}

export function nowPaymentsIpnConfigured() {
  return Boolean(ipnSecret());
}

/** Never infer IPN callback from Host/X-Forwarded-Host or preview deployments.
 * Payment callbacks must be pinned to the verified public production origin.
 */
export function nowPaymentsCallbackUrl(): string | null {
  const configured = (process.env["VITE_PUBLIC_APP_URL"] || process.env["PUBLIC_APP_URL"] || "").trim();
  if (!configured) return null;
  try {
    const url = new URL(configured);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
      || (url.pathname !== "/" && url.pathname !== "") || url.port) return null;
    return url.origin + "/api/payments/now/ipn";
  } catch { return null; }
}

export function createOrderId(planId: VetoPlanId) {
  return `veto_${planId}_${randomUUID()}`;
}

async function nowFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const key = apiKey();
  if (!key) throw new Error("NOWPAYMENTS_NOT_CONFIGURED");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      ...(init?.headers || {}),
    },
  });
  const body = await response.text();
  let parsed: unknown = null;
  try { parsed = body ? JSON.parse(body) : null; } catch { parsed = { message: body }; }
  if (!response.ok) {
    const message = typeof parsed === "object" && parsed && "message" in parsed ? String((parsed as { message?: unknown }).message) : `NOWPayments ${response.status}`;
    throw new Error(`NOWPAYMENTS_API_ERROR:${message}`);
  }
  return parsed as T;
}

export async function createNowPayment(input: {
  planId: VetoPlanId;
  payCurrency: string;
  callbackUrl: string;
}) {
  const plan = VETO_PLANS[input.planId];
  const orderId = createOrderId(input.planId);
  const payment = await nowFetch<NowPayment>("/payment", {
    method: "POST",
    body: JSON.stringify({
      price_amount: plan.priceUsd,
      price_currency: "usd",
      pay_currency: input.payCurrency.toLowerCase(),
      ipn_callback_url: input.callbackUrl,
      order_id: orderId,
      order_description: plan.label,
    }),
  });
  return { orderId, plan, payment };
}

export async function getNowPayment(paymentId: string) {
  return nowFetch<NowPayment>(`/payment/${encodeURIComponent(paymentId)}`, { method: "GET" });
}

function sortDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (!value || typeof value !== "object") return value;
  return Object.keys(value as Record<string, unknown>)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = sortDeep((value as Record<string, unknown>)[key]);
      return acc;
    }, {});
}

export function verifyNowPaymentsIpn(payload: unknown, signature: string | null) {
  const secret = ipnSecret();
  if (!secret || !signature) return false;
  const canonical = JSON.stringify(sortDeep(payload));
  const expected = createHmac("sha512", secret).update(canonical).digest("hex");
  const supplied = signature.trim().toLowerCase();
  if (supplied.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(expected));
}

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key };
}

async function supabaseWrite(path: string, init: RequestInit) {
  const { url, key } = supabaseConfig();
  if (!url || !key) return { persisted: false as const, reason: "SUPABASE_SERVER_ENV_MISSING" };
  const legacyAuthorization = key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {};
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      ...legacyAuthorization,
      "content-type": "application/json",
      prefer: "return=minimal,resolution=merge-duplicates",
      ...(init.headers || {}),
    },
  });
  if (!response.ok) throw new Error(`SUPABASE_COMMERCE_WRITE_FAILED:${response.status}:${await response.text()}`);
  return { persisted: true as const };
}

export async function persistPaymentCreated(input: { orderId: string; planId: VetoPlanId; payment: NowPayment; userId?: string | null }) {
  return supabaseWrite("veto_payment_orders?on_conflict=order_id", {
    method: "POST",
    body: JSON.stringify({
      order_id: input.orderId,
      user_id: input.userId || null,
      provider: "NOWPAYMENTS",
      plan_id: input.planId,
      price_amount: input.payment.price_amount,
      price_currency: input.payment.price_currency,
      pay_currency: input.payment.pay_currency || null,
      provider_payment_id: String(input.payment.payment_id),
      pay_address: input.payment.pay_address || null,
      pay_amount: input.payment.pay_amount ?? null,
      payment_status: input.payment.payment_status || "created",
      provider_payload: input.payment,
      updated_at: new Date().toISOString(),
    }),
  });
}

/** An IPN is signed, but must also be bound to the actual saved, verified
 * payment identity. A server-side provider recheck is required before PRO.
 * Replayed or out-of-order events must never extend a completed subscription.
 */
export async function persistPaymentIpn(payload: Record<string, unknown>) {
  const paymentId = String(payload["payment_id"] || "");
  const orderId = String(payload["order_id"] || "");
  const status = String(payload["payment_status"] || "").toLowerCase();
  if (!paymentId || !orderId || !status) throw new Error("NOWPAYMENTS_IPN_MISSING_IDENTIFIERS");
  if (!/^veto_pro_monthly_[0-9a-f-]{36}$/i.test(orderId)) throw new Error("INVALID_VETO_ORDER_ID");
  if (!["waiting", "confirming", "confirmed", "sending", "partially_paid", "finished", "failed", "refunded", "expired"].includes(status)) {
    throw new Error("UNKNOWN_PAYMENT_STATUS");
  }
  const { url, key } = supabaseConfig();
  if (!url || !key) throw new Error("SUPABASE_SERVER_ENV_MISSING");
  const headers = {
    apikey: key,
    ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
  };
  const query = new URLSearchParams({
    order_id: "eq." + orderId,
    select: "order_id,provider,provider_payment_id,price_amount,price_currency,pay_amount,pay_currency,payment_status",
    limit: "1",
  });
  const orderResponse = await fetch(`${url}/rest/v1/veto_payment_orders?${query}`, {
    headers, signal: AbortSignal.timeout(8000),
  });
  if (!orderResponse.ok) throw new Error("PAYMENT_ORDER_LOOKUP_FAILED:" + orderResponse.status);
  const rows = await orderResponse.json() as Array<{
    order_id: string; provider: string; provider_payment_id: string;
    price_amount: number; price_currency: string; pay_amount: number | null;
    pay_currency: string | null; payment_status: string;
  }>;
  const order = rows[0];
  if (!order || order.provider !== "NOWPAYMENTS" || order.provider_payment_id !== paymentId)
    throw new Error("PAYMENT_ORDER_IDENTITY_MISMATCH");

  // A validly signed webhook is not by itself proof that the original price
  // was actually paid. For finished payments, verify directly with provider.
  if (status === "finished") {
    const verified = await getNowPayment(paymentId);
    const priced = Number(verified.price_amount);
    if (String(verified.payment_id) !== paymentId || verified.order_id !== orderId
      || verified.payment_status !== "finished"
      || !Number.isFinite(priced) || Math.abs(priced - Number(order.price_amount)) > 0.01
      || String(verified.price_currency).toLowerCase() !== String(order.price_currency).toLowerCase()
      || String(verified.pay_currency || "").toLowerCase() !== String(order.pay_currency || "").toLowerCase()) {
      throw new Error("PROVIDER_FINISHED_PAYMENT_MISMATCH");
    }
  }

  if (order.payment_status === "finished") {
    // IPN retries must not mutate a finished payment or renew its entitlement.
    return { paymentId, orderId, status: "finished" };
  }
  if (status !== "finished" && ["failed", "refunded", "expired"].includes(order.payment_status)) {
    return { paymentId, orderId, status: order.payment_status };
  }
  const persistence = await supabaseWrite(
    `veto_payment_orders?order_id=eq.${encodeURIComponent(orderId)}&provider_payment_id=eq.${encodeURIComponent(paymentId)}&payment_status=neq.finished`, {
      method: "PATCH",
      body: JSON.stringify({
        payment_status: status,
        provider_payload: payload,
        updated_at: new Date().toISOString(),
        ...(status === "finished" ? { finished_at: new Date().toISOString() } : {}),
      }),
    },
  );
  if (!persistence.persisted) throw new Error("PAYMENT_IPN_NOT_PERSISTED");
  return { paymentId, orderId, status };
}
