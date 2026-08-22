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
  "access-control-allow-methods": "POST, OPTIONS",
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = secretKey();
  if (!url || !key) return json({ error: "collector_not_configured" }, 503);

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

  const authHeader = req.headers.get("authorization") ?? "";
  let userId: string | null = null;
  if (authHeader.startsWith("Bearer ")) {
    const publishableRaw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
    let publishable = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    if (publishableRaw) {
      try { publishable = (JSON.parse(publishableRaw) as Record<string, string>).default ?? publishable; } catch { /* noop */ }
    }
    if (publishable) {
      const authClient = createClient(url, publishable, { global: { headers: { Authorization: authHeader } } });
      const { data } = await authClient.auth.getUser();
      userId = data.user?.id ?? null;
    }
  }

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await admin.schema("private").from("product_events").insert({
    event_name: name,
    event_timestamp: eventDate.toISOString(),
    session_id: sessionId,
    path,
    referrer,
    properties,
    source: "web",
    user_id: userId,
    user_agent: (req.headers.get("user-agent") ?? "").slice(0, 512) || null,
  });

  if (error) {
    console.error("product-events insert failed", { code: error.code, message: error.message });
    return json({ error: "storage_unavailable" }, 503);
  }

  return json({ ok: true }, 202);
});
