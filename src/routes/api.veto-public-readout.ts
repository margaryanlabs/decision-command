import { createFileRoute } from "@tanstack/react-router";
import { buildVetoPublicReadout, VETO_READOUT_SYMBOLS } from "@/domain/veto-public-readout";
import { resolvePublicSupabaseConfig } from "@/lib/supabase-public-config";

/**
 * Narrow public source projection for ChatGPT/browser consumers.
 * Reads the same guest-safe VETO views as /live; no session, service-role key,
 * arbitrary SQL/RPC/URL, private holdings or executable trading command.
 */
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const config = resolvePublicSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

async function publicRows(path: string): Promise<Record<string, unknown>[]> {
  const response = await fetch(config.url + "/rest/v1" + path, {
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
    headers: { apikey: config.publishableKey, Accept: "application/json" },
  });
  if (!response.ok) throw new Error("PUBLIC_READ_MODEL_UNAVAILABLE");
  const text = await response.text();
  if (text.length > 25_000) throw new Error("PUBLIC_READ_MODEL_TOO_LARGE");
  const payload: unknown = JSON.parse(text);
  if (!Array.isArray(payload) || payload.length > 20 ||
      payload.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("PUBLIC_READ_MODEL_INVALID");
  }
  return payload as Record<string, unknown>[];
}

export const Route = createFileRoute("/api/veto-public-readout")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const symbol = (new URL(request.url).searchParams.get("symbol") ?? "BTC").toUpperCase();
        if (!VETO_READOUT_SYMBOLS.includes(symbol)) {
          return Response.json({ kind: "VETO_PUBLIC_READOUT_V1", error: "INVALID_SYMBOL", authorizesTrade: false }, { status: 400, headers: HEADERS });
        }
        const predicate = "&symbol=eq." + symbol;
        try {
          const [heartbeats, states, safety, admissions] = await Promise.all([
            publicRows("/veto_runtime_health_latest?select=status,heartbeat_at&order=heartbeat_at.desc&limit=1"),
            publicRows("/veto_market_state_latest?select=symbol,event_ts,market_state,data_quality_status,data_quality_score" + predicate + "&order=event_ts.desc&limit=1"),
            publicRows("/veto_market_safety_latest?select=symbol,event_ts,verdict,safety_score" + predicate + "&order=event_ts.desc&limit=1"),
            publicRows("/veto_trade_admission_latest?select=symbol,direction,event_ts,action,expires_at,confidence,evidence_coverage,score,model_version,hard_vetoes,review_reasons" + predicate + "&order=event_ts.desc&limit=4"),
          ]);
          return Response.json(buildVetoPublicReadout(symbol, { heartbeats, states, safety, admissions }), { headers: HEADERS });
        } catch {
          return Response.json({
            kind: "VETO_PUBLIC_READOUT_V1", requestedSymbol: symbol,
            checkedAt: new Date().toISOString(), sourceVerified: false,
            status: "UNAVAILABLE", reason: "PUBLIC_READ_MODEL_UNAVAILABLE",
            verifiedLiveTradeDecisionAvailable: false, authorizesTrade: false,
            liveExchangeQuoteVerified: false,
          }, { status: 503, headers: HEADERS });
        }
      },
    },
  },
});
