import { buildVetoPublicReadout, VETO_READOUT_SYMBOLS } from "@/domain/veto-public-readout";
import { resolvePublicSupabaseConfig } from "@/lib/supabase-public-config";
import { createVetoPublicReadBackpressure } from "@/domain/veto-public-read-backpressure";

/** Only known, guest-readable VETO views. Both HTTP and MCP share this service. */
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

const backpressure=createVetoPublicReadBackpressure(12_000);
export async function fetchVetoPublicReadout(symbol:string) {
  if(!VETO_READOUT_SYMBOLS.includes(symbol)) throw new Error("INVALID_SYMBOL");
  return backpressure.run(async()=>{
  const predicate = "&symbol=eq." + symbol;
  const [heartbeats, states, safety, admissions] = await Promise.all([
    publicRows("/veto_runtime_health_latest?select=status,heartbeat_at&order=heartbeat_at.desc&limit=1"),
    publicRows("/veto_market_state_latest?select=symbol,event_ts,market_state,data_quality_status,data_quality_score" + predicate + "&order=event_ts.desc&limit=1"),
    publicRows("/veto_market_safety_latest?select=symbol,event_ts,verdict,safety_score,reasons,reevaluate_when" + predicate + "&order=event_ts.desc&limit=1"),
    publicRows("/veto_trade_admission_latest?select=symbol,direction,event_ts,action,expires_at,confidence,evidence_coverage,score,model_version,hard_vetoes,review_reasons,net_edge_bps,required_edge_bps,reevaluate_when" + predicate + "&order=event_ts.desc&limit=4"),
  ]);
  const result=buildVetoPublicReadout(symbol,{heartbeats,states,safety,admissions});
  if(!result) throw new Error("READOUT_UNAVAILABLE");
  return result;
  });
}
