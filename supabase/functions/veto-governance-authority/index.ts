import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const actions = new Set([
  "REVIEW_ACCEPT", "REVIEW_REJECT", "PROMOTION_APPROVE", "PROMOTION_EXECUTE",
  "CHAMPION_REQUEST", "CHAMPION_APPROVE", "CHAMPION_SWITCH",
]);
const response = (status: number, body: Record<string, unknown>, origin?: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Vary": "Origin",
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    },
  });

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      "Vary": "Origin",
      ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    } });
  }
  if (req.method !== "POST") return response(405, { ok: false, code: "METHOD_NOT_ALLOWED" }, origin);

  const url = Deno.env.get("SUPABASE_URL");
  const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !publishableKey || !serviceKey) {
    return response(503, { ok: false, code: "AUTHORITY_UNAVAILABLE" }, origin);
  }

  const userClient = createClient(url, publishableKey, {
    global: { headers: { Authorization: req.headers.get("authorization") ?? "" } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await userClient.auth.getUser();
  if (!data.user) return response(401, { ok: false, code: "AUTH_REQUIRED" }, origin);

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "";
  const targetId = typeof body?.targetId === "string" ? body.targetId : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
  const idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!actions.has(action) || !/^[0-9a-f-]{36}$/i.test(targetId) || reason.length < 8 || idempotencyKey.length < 16) {
    return response(400, { ok: false, code: "INVALID_REQUEST" }, origin);
  }

  const server = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await server.rpc("server_governance_action", {
    p_actor: data.user.id,
    p_action: action,
    p_target: targetId,
    p_reason: reason,
    p_idempotency_key: idempotencyKey,
  });
  if (error) {
    const status = error.code === "42501" ? 403 : error.code === "22023" ? 400 : 409;
    return response(status, { ok: false, code: status === 403 ? "OPERATOR_AUTHORIZATION_REQUIRED" : "AUTHORITY_ACTION_REJECTED" }, origin);
  }
  return response(200, { ok: true, result }, origin);
});