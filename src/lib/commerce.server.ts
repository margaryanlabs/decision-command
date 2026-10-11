import { VETO_PLANS, type VetoPlanId } from "@/lib/nowpayments.server";

function config() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key };
}

export function commercePersistenceConfigured() {
  const {url,key}=config();
  return Boolean(url && key);
}

async function adminFetch(path: string, init?: RequestInit) {
  const { url, key } = config();
  if (!url || !key) throw new Error("SUPABASE_SERVER_ENV_MISSING");
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
}

export async function grantFinishedNowPaymentEntitlement(orderId: string) {
  const query = `veto_payment_orders?order_id=eq.${encodeURIComponent(orderId)}&select=order_id,user_id,plan_id,payment_status&limit=1`;
  const response = await adminFetch(query);
  if (!response.ok) throw new Error(`PAYMENT_ORDER_READ_FAILED:${response.status}`);
  const rows = await response.json() as Array<{ order_id: string; user_id: string | null; plan_id: string; payment_status: string }>;
  const order = rows[0];
  if (!order) throw new Error("PAYMENT_ORDER_NOT_FOUND");
  if (order.payment_status !== "finished") return { granted: false as const, reason: "PAYMENT_NOT_FINISHED" };
  if (!order.user_id) return { granted: false as const, reason: "ORDER_HAS_NO_USER" };
  if (!(order.plan_id in VETO_PLANS)) throw new Error("UNKNOWN_PLAN_ON_ORDER");
  const plan = VETO_PLANS[order.plan_id as VetoPlanId];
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

export async function getActiveEntitlements(userId: string) {
  const now = new Date().toISOString();
  const response = await adminFetch(`veto_entitlements?user_id=eq.${encodeURIComponent(userId)}&status=eq.active&expires_at=gt.${encodeURIComponent(now)}&select=plan_id,expires_at,source_provider&order=expires_at.desc`);
  if (!response.ok) throw new Error(`ENTITLEMENT_READ_FAILED:${response.status}`);
  return response.json() as Promise<Array<{ plan_id: string; expires_at: string; source_provider: string }>>;
}
