import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.111.0";

const allowedEvents = new Set([
  "page_view",
  "view_why_veto",
  "view_pricing",
  "view_faq",
  "signup_start",
  "signup_complete",
  "signin_complete",
  "policy_complete",
  "first_decision_start",
  "portfolio_connect_start",
  "public_market_continue",
  "cta_click",
]);

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "content-type": "application/json", "cache-control": "no-store" },
  });
}

function secretKey() {
  const modern = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (modern) {
    try {
      const parsed = JSON.parse(modern) as Record<string, string>;
      if (parsed.default) return parsed.default;
    } catch {
      // Fall through to the legacy server-only key.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function publishableKey() {
  const modern = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  let publishable = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (modern) {
    try {
      publishable = (JSON.parse(modern) as Record<string, string>).default ?? publishable;
    } catch {
      // Keep legacy publishable key fallback.
    }
  }
  return publishable;
}

async function authenticatedUser(url: string, authHeader: string) {
  if (!authHeader.startsWith("Bearer ")) return null;
  const publishable = publishableKey();
  if (!publishable) return null;
  const authClient = createClient(url, publishable, { global: { headers: { Authorization: authHeader } } });
  const { data, error } = await authClient.auth.getUser();
  if (error) return null;
  return data.user ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = secretKey();
  if (!url || !key) return json({ error: "collector_not_configured" }, 503);

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  if (req.method === "GET") {
    const user = await authenticatedUser(url, req.headers.get("authorization") ?? "");
    if (!user) return json({ error: "unauthorized" }, 401);

    const requestUrl = new URL(req.url);
    const requestedDays = Number(requestUrl.searchParams.get("days") ?? "30");
    const days = Math.min(90, Math.max(1, Number.isFinite(requestedDays) ? Math.floor(requestedDays) : 30));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const { data, error } = await admin
      .schema("private")
      .from("product_funnel_daily")
      .select("day,home_views,buyer_proof_views,signup_starts,signup_completes,policy_completes,first_decision_starts,sessions")
      .gte("day", since)
      .order("day", { ascending: true });

    if (error) {
      console.error("product-events aggregate read failed", { code: error.code, message: error.message });
      return json({ error: "aggregate_unavailable" }, 503);
    }

    return json({ ok: true, days, rows: data ?? [] });
  }

  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const name = typeof payload.name === "string" ? payload.name : "";
  const path = typeof payload.path === "string" ? payload.path.slice(0, 512) : "";
  const sessionId = typeof payload.sessionId === "string" ? payload.sessionId.slice(0, 160) : "";
  const timestamp = typeof payload.timestamp === "string" ? payload.timestamp : "";
  const referrer = typeof payload.referrer === "string" ? payload.referrer.slice(0, 1024) : null;
  const properties = payload.properties && typeof payload.properties === "object" && !Array.isArray(payload.properties)
    ? payload.properties
    : {};

  if (!allowedEvents.has(name) || !path || sessionId.length < 8 || !timestamp) {
    return json({ error: "invalid_event" }, 400);
  }

  const eventDate = new Date(timestamp);
  if (Number.isNaN(eventDate.getTime())) return json({ error: "invalid_timestamp" }, 400);
  const skewMs = Math.abs(Date.now() - eventDate.getTime());
  if (skewMs > 1000 * 60 * 60 * 24 * 7) return json({ error: "timestamp_out_of_range" }, 400);

  const user = await authenticatedUser(url, req.headers.get("authorization") ?? "");
  const { error } = await admin.schema("private").from("product_events").insert({
    event_name: name,
    event_timestamp: eventDate.toISOString(),
    session_id: sessionId,
    path,
    referrer,
    properties,
    source: "web",
    user_id: user?.id ?? null,
    user_agent: (req.headers.get("user-agent") ?? "").slice(0, 512) || null,
  });

  if (error) {
    console.error("product-events insert failed", { code: error.code, message: error.message });
    return json({ error: "storage_unavailable" }, 503);
  }

  return json({ ok: true }, 202);
});