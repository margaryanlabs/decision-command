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

/** Fail closed before creating an external invoice if the canonical ledger
 * or entitlement table is missing, inaccessible or not yet migrated. Presence
 * of a service key is NOT sufficient proof of durable commerce readiness. */
export async function verifyCommerceStorageReady(): Promise<boolean> {
  if (!commercePersistenceConfigured()) return false;
  try {
    const signal = AbortSignal.timeout(6000);
    const [orders, entitlements] = await Promise.all([
      adminFetch("veto_payment_orders?select=order_id&limit=0", {method:"GET",signal}),
      adminFetch("veto_entitlements?select=entitlement_id&limit=0", {method:"GET",signal}),
    ]);
    return orders.ok && entitlements.ok;
  } catch { return false; }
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
    headers: { prefer: "return=minimal,resolution=ignore-duplicates" },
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
  // Provider retries are common; on_conflict above MUST IGNORE duplicates.
  // Re-fetch the immutable original expiry. Replaying the same finished order
  // can never reset the starts_at clock or add another paid 30-day period.
  const params = new URLSearchParams({
    user_id: "eq." + order.user_id,
    source_order_id: "eq." + order.order_id,
    select: "expires_at,status",
    limit: "1",
  });
  const check = await adminFetch(`veto_entitlements?${params}`);
  if (!check.ok) throw new Error(`ENTITLEMENT_VERIFY_FAILED:${check.status}`);
  const verifiedRows = await check.json() as Array<{expires_at: string; status: string}>;
  const saved = verifiedRows[0];
  if (!saved || !Number.isFinite(Date.parse(saved.expires_at))) throw new Error("ENTITLEMENT_NOT_DURABLY_STORED");
  return { granted: saved.status === "active" && Date.parse(saved.expires_at) > Date.now(),
    expiresAt: saved.expires_at };
}

export async function getActiveEntitlements(userId: string) {
  const now = new Date().toISOString();
  const response = await adminFetch(`veto_entitlements?user_id=eq.${encodeURIComponent(userId)}&status=eq.active&expires_at=gt.${encodeURIComponent(now)}&select=plan_id,expires_at,source_provider&order=expires_at.desc`);
  if (!response.ok) throw new Error(`ENTITLEMENT_READ_FAILED:${response.status}`);
  return response.json() as Promise<Array<{ plan_id: string; expires_at: string; source_provider: string }>>;
}

/** Customer-visible status is scoped to the verified JWT subject on the server;
 * no payment address, provider token or private payload is returned. */
export async function getUserPaymentOrderStatus(userId: string, orderId: string) {
  if (!/^veto_pro_monthly_[0-9a-f-]{36}$/i.test(orderId)) throw new Error("INVALID_ORDER_ID");
  const query = new URLSearchParams({
    user_id: "eq." + userId,
    order_id: "eq." + orderId,
    select: "order_id,plan_id,payment_status,created_at,updated_at",
    limit: "1",
  });
  const lookup = await adminFetch(`veto_payment_orders?${query}`);
  if (!lookup.ok) throw new Error("PAYMENT_STATUS_LOOKUP_FAILED:" + lookup.status);
  const orders = await lookup.json() as Array<{order_id: string; plan_id: string; payment_status: string; created_at: string; updated_at: string}>;
  const order = orders[0];
  if (!order) return null;
  const entitlementQuery = new URLSearchParams({
    user_id: "eq." + userId,
    source_order_id: "eq." + orderId,
    select: "plan_id,status,expires_at",
    limit: "1",
  });
  const verified = await adminFetch(`veto_entitlements?${entitlementQuery}`);
  if (!verified.ok) throw new Error("ENTITLEMENT_STATUS_LOOKUP_FAILED:" + verified.status);
  const entries = await verified.json() as Array<{plan_id: string; status: string; expires_at: string}>;
  const entitlement = entries.find(row =>
    row.plan_id === "pro_monthly" && row.status === "active" && Date.parse(row.expires_at) > Date.now(),
  );
  return { orderId: order.order_id, planId: order.plan_id, status: order.payment_status,
    createdAt: order.created_at, updatedAt: order.updated_at,
    proVerified: Boolean(entitlement), expiresAt: entitlement?.expires_at ?? null };
}
