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

function configuredPublicOrigin() {
  const raw = (process.env.VETO_PUBLIC_ORIGIN || process.env.PUBLIC_APP_ORIGIN || "").trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function nowPaymentsConfigured() {
  return Boolean(apiKey() && ipnSecret() && configuredPublicOrigin());
}

export function nowPaymentsIpnConfigured() {
  return Boolean(ipnSecret());
}

export function paymentCallbackUrl() {
  const origin = configuredPublicOrigin();
  if (!origin) throw new Error("VETO_PUBLIC_ORIGIN_NOT_CONFIGURED");
  return `${origin}/api/payments/now/ipn`;
}

export function createOrderId(planId: VetoPlanId) {
  return `veto_${planId}_${randomUUID()}`;
}

async function nowFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const key = apiKey();
  if (!key) throw new Error("NOWPAYMENTS_NOT_CONFIGURED");
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    cache: "no-store",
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

export async function verifyNowPaymentWithProvider(payload: Record<string, unknown>) {
  const paymentId = String(payload.payment_id || "").trim();
  const orderId = String(payload.order_id || "").trim();
  if (!paymentId || !orderId) throw new Error("NOWPAYMENTS_IPN_MISSING_IDENTIFIERS");

  const remote = await getNowPayment(paymentId);
  const remotePaymentId = String(remote.payment_id || "").trim();
  const remoteOrderId = String(remote.order_id || "").trim();
  if (remotePaymentId !== paymentId) throw new Error("NOWPAYMENTS_PAYMENT_ID_MISMATCH");
  if (!remoteOrderId || remoteOrderId !== orderId) throw new Error("NOWPAYMENTS_ORDER_ID_MISMATCH");
  if (!remote.payment_status) throw new Error("NOWPAYMENTS_PROVIDER_STATUS_MISSING");
  return remote;
}

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return { url, key };
}

async function supabaseWrite(path: string, init: RequestInit, requireAffected = false) {
  const { url, key } = supabaseConfig();
  if (!url || !key) return { persisted: false as const, reason: "SUPABASE_SERVER_ENV_MISSING" };
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      prefer: "return=minimal,resolution=merge-duplicates",
      ...(init.headers || {}),
    },
  });
  const responseBody = await response.text();
  if (!response.ok) throw new Error(`SUPABASE_COMMERCE_WRITE_FAILED:${response.status}:${responseBody}`);
  if (requireAffected) {
    let rows: unknown = [];
    try { rows = responseBody ? JSON.parse(responseBody) : []; } catch { rows = []; }
    if (!Array.isArray(rows) || rows.length === 0) throw new Error("PAYMENT_ORDER_PROVIDER_ID_MISMATCH");
  }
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

export async function persistPaymentIpn(payment: NowPayment) {
  const paymentId = String(payment.payment_id || "").trim();
  const orderId = String(payment.order_id || "").trim();
  const status = String(payment.payment_status || "").trim().toLowerCase();
  if (!paymentId || !orderId || !status) throw new Error("NOWPAYMENTS_IPN_MISSING_IDENTIFIERS");

  const patch: Record<string, unknown> = {
    payment_status: status,
    provider_payload: payment,
    pay_address: payment.pay_address || null,
    pay_amount: payment.pay_amount ?? null,
    updated_at: new Date().toISOString(),
  };
  if (status === "finished") patch.finished_at = new Date().toISOString();

  await supabaseWrite(
    `veto_payment_orders?order_id=eq.${encodeURIComponent(orderId)}&provider_payment_id=eq.${encodeURIComponent(paymentId)}`,
    {
      method: "PATCH",
      headers: { prefer: "return=representation" },
      body: JSON.stringify(patch),
    },
    true,
  );
  return { paymentId, orderId, status };
}
