import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

type Venue = "binance" | "bybit";
type Action = "connect" | "rotate" | "verify" | "refresh" | "status" | "revoke" | "disconnect";
type Credentials = { apiKey: string; apiSecret: string };

const jsonHeaders = (req: Request) => {
  const origin = req.headers.get("origin");
  const headers: Record<string, string> = { "Content-Type": "application/json", "Vary": "Origin" };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
};
const reply = (req: Request, status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: jsonHeaders(req) });

const clean = (value: unknown, max = 512) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const isVenue = (value: unknown): value is Venue => value === "binance" || value === "bybit";
const isAction = (value: unknown): value is Action =>
  value === "connect" || value === "rotate" || value === "verify" || value === "refresh" ||
  value === "status" || value === "revoke" || value === "disconnect";

async function hmacSha256(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function fetchJson(url: string, headers: HeadersInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
    return { ok: response.ok, payload };
  } finally {
    clearTimeout(timeout);
  }
}

function containsSensitivePermission(value: unknown): boolean {
  if (typeof value === "string") return /(trade|withdraw|transfer|order|position)/i.test(value);
  if (Array.isArray(value)) return value.some(containsSensitivePermission);
  if (value && typeof value === "object") return Object.values(value).some(containsSensitivePermission);
  return false;
}

type Verification = { ok: true; accountLabel: string; providerAccountId: string | null } | { ok: false; code: string };

async function verifyBinance(credentials: Credentials): Promise<Verification> {
  const timestamp = Date.now().toString();
  const query = new URLSearchParams({ recvWindow: "5000", timestamp }).toString();
  const signature = await hmacSha256(credentials.apiSecret, query);
  const result = await fetchJson(
    "https://api.binance.com/sapi/v1/account/apiRestrictions?" + query + "&signature=" + signature,
    { "X-MBX-APIKEY": credentials.apiKey },
  );
  const data = result.payload;
  if (!result.ok || !data) return { ok: false, code: "INVALID_OR_UNAVAILABLE" };

  const restricted = [
    "enableWithdrawals",
    "enableInternalTransfer",
    "permitsUniversalTransfer",
    "enableMargin",
    "enableFutures",
    "enableVanillaOptions",
    "enableFixApiTrade",
    "enableSpotAndMarginTrading",
    "enablePortfolioMarginTrading",
  ].some((field) => data[field] === true);
  if (data.enableReading !== true || restricted) return { ok: false, code: "PERMISSION_REJECTED" };

  return { ok: true, accountLabel: "Binance read-only", providerAccountId: null };
}

async function verifyBybit(credentials: Credentials): Promise<Verification> {
  const timestamp = Date.now().toString();
  const recvWindow = "5000";
  const signature = await hmacSha256(credentials.apiSecret, timestamp + credentials.apiKey + recvWindow);
  const result = await fetchJson("https://api.bybit.com/v5/user/query-api", {
    "X-BAPI-API-KEY": credentials.apiKey,
    "X-BAPI-SIGN": signature,
    "X-BAPI-TIMESTAMP": timestamp,
    "X-BAPI-RECV-WINDOW": recvWindow,
  });
  const data = result.payload;
  const account = data?.result && typeof data.result === "object" ? data.result as Record<string, unknown> : null;
  if (!result.ok || data?.retCode !== 0 || !account) return { ok: false, code: "INVALID_OR_UNAVAILABLE" };
  if (Number(account.readOnly) !== 1 || containsSensitivePermission(account.permissions)) {
    return { ok: false, code: "PERMISSION_REJECTED" };
  }

  const accountId = clean(account.userID, 120) || null;
  return {
    ok: true,
    accountLabel: accountId ? "Bybit UID •••" + accountId.slice(-6) : "Bybit read-only",
    providerAccountId: accountId,
  };
}

async function verifyVenue(venue: Venue, credentials: Credentials) {
  return venue === "binance" ? verifyBinance(credentials) : verifyBybit(credentials);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      ...jsonHeaders(req),
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    } });
  }
  if (req.method !== "POST") return reply(req, 405, { ok: false, code: "METHOD_NOT_ALLOWED" });

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishableKey || !serviceKey) {
    return reply(req, 503, { ok: false, code: "VAULT_UNAVAILABLE" });
  }

  const authorization = req.headers.get("authorization") ?? "";
  const userClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData } = await userClient.auth.getUser();
  const user = userData.user;
  if (!user) return reply(req, 401, { ok: false, code: "AUTH_REQUIRED" });

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = body?.action;
  const venue = body?.venue;
  if (!body || !isAction(action)) return reply(req, 400, { ok: false, code: "INVALID_REQUEST" });
  if (action !== "status" && !isVenue(venue)) {
    return reply(req, 400, { ok: false, code: venue === "okx" ? "OKX_PERMISSION_VERIFICATION_UNAVAILABLE" : "UNSUPPORTED_VENUE" });
  }

  const server = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (action === "status") {
    const { data, error } = await server.rpc("vault_list_connections", { p_user_id: user.id });
    if (error) return reply(req, 503, { ok: false, code: "VAULT_UNAVAILABLE" });
    return reply(req, 200, { ok: true, connections: data ?? [] });
  }

  const safeVenue = venue as Venue;
  if (action === "connect" || action === "rotate") {
    const raw = body.credentials as Record<string, unknown> | undefined;
    const credentials: Credentials = { apiKey: clean(raw?.apiKey, 512), apiSecret: clean(raw?.apiSecret, 1024) };
    const idempotencyKey = clean(body.idempotencyKey, 160);
    if (!credentials.apiKey || !credentials.apiSecret || idempotencyKey.length < 16) {
      return reply(req, 400, { ok: false, code: "INVALID_REQUEST" });
    }

    const verified = await verifyVenue(safeVenue, credentials);
    if (!verified.ok) {
      return reply(req, 400, { ok: false, code: verified.code });
    }

    const requestHash = await sha256(safeVenue + ":" + credentials.apiKey);
    const { data, error } = await server.rpc("vault_store_credential", {
      p_user_id: user.id,
      p_venue: safeVenue,
      p_api_key: credentials.apiKey,
      p_api_secret: credentials.apiSecret,
      p_account_label: verified.accountLabel,
      p_provider_account_id: verified.providerAccountId,
      p_operation: action.toUpperCase(),
      p_idempotency_key: idempotencyKey,
      p_request_hash: requestHash,
    });
    if (error) {
      const code = error.code === "23505" ? "ACTIVE_CONNECTION_EXISTS" : "VAULT_UNAVAILABLE";
      return reply(req, code === "ACTIVE_CONNECTION_EXISTS" ? 409 : 503, { ok: false, code });
    }
    return reply(req, 200, { ok: true, connection: data });
  }

  if (action === "verify" || action === "refresh") {
    const { data: loaded, error: loadError } = await server.rpc("vault_load_credential", {
      p_user_id: user.id,
      p_venue: safeVenue,
    });
    if (loadError || !loaded || typeof loaded !== "object") {
      return reply(req, 404, { ok: false, code: "NO_ACTIVE_CONNECTION" });
    }
    const material = loaded as Record<string, unknown>;
    const credentials = { apiKey: clean(material.api_key, 512), apiSecret: clean(material.api_secret, 1024) };
    const verified = credentials.apiKey && credentials.apiSecret
      ? await verifyVenue(safeVenue, credentials)
      : { ok: false as const, code: "VAULT_UNAVAILABLE" };

    const { error: recordError } = await server.rpc("vault_record_verification", {
      p_user_id: user.id,
      p_venue: safeVenue,
      p_verified: verified.ok,
      p_account_label: verified.ok ? verified.accountLabel : null,
      p_provider_account_id: verified.ok ? verified.providerAccountId : null,
      p_reason_code: verified.ok ? null : verified.code,
    });
    if (recordError) return reply(req, 503, { ok: false, code: "VAULT_UNAVAILABLE" });
    return reply(req, verified.ok ? 200 : 409, {
      ok: verified.ok,
      code: verified.ok ? "VERIFIED" : verified.code,
    });
  }

  const idempotencyKey = clean(body.idempotencyKey, 160);
  if (idempotencyKey.length < 16) return reply(req, 400, { ok: false, code: "INVALID_REQUEST" });
  const requestHash = await sha256(safeVenue + ":" + action);
  const { data, error } = await server.rpc("vault_revoke_credential", {
    p_user_id: user.id,
    p_venue: safeVenue,
    p_operation: action.toUpperCase(),
    p_idempotency_key: idempotencyKey,
    p_request_hash: requestHash,
  });
  if (error) return reply(req, 503, { ok: false, code: "VAULT_UNAVAILABLE" });
  return reply(req, 200, { ok: true, connection: data });
});
