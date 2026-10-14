/**
 * Safe PUBLIC projection of the VETO worker read models.
 * These observations are already exposed to unauthenticated VETO visitors.
 * No unverified admission, worker heartbeat or market-state label is a trade signal.
 */
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";
import { evidenceFresh, finiteRange, HEARTBEAT_MAX_AGE_MS, SAFETY_MAX_AGE_MS, ADMISSION_MAX_AGE_MS, timestampMs } from "./evidence-freshness.ts";

type Row = Record<string, unknown>;
const STATES = new Set(["WAIT", "VETO", "OBSERVE", "READY", "NO_DATA"]);
const VERDICTS = new Set(["CLEAN", "CAUTION", "HIGH_RISK", "VETO"]);
const ACTIONS = new Set(["WAIT", "VETO", "ENTER_LONG", "ENTER_SHORT"]);
const object = (v: unknown): v is Row => !!v && typeof v === "object" && !Array.isArray(v);
const rows = (v: unknown): Row[] => Array.isArray(v) && v.length <= 20 && v.every(object) ? v : [];
const safe = (v: unknown, max = 50) => typeof v === "string" ? v.slice(0, max) : null;
const boundedCodes = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && /^[A-Z0-9_-]{2,70}$/.test(x)).slice(0, 6) : [];
const boundedReviewNotes = (value: unknown): string[] =>
  Array.isArray(value) ? value
    .filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 240 &&
      !/[<>\\u0000-\\u001f]/.test(x))
    .map(x => x.trim().slice(0, 180))
    .filter(Boolean).slice(0, 5) : [];
const publicBps = (value: unknown, minimum: number): number | null =>
  finiteRange(value, minimum, 10_000) ? Math.round(value * 100) / 100 : null;
const newest = (items: Row[]): Row | undefined =>
  [...items].sort((a,b) => (timestampMs(b["event_ts"]) ?? 0) - (timestampMs(a["event_ts"]) ?? 0))[0];

export const VETO_READOUT_SYMBOLS = [...PRODUCTION_DECISION_SYMBOLS] as readonly string[];
export type VetoPublicReadoutInput = {
  heartbeats: unknown;
  states: unknown;
  safety: unknown;
  admissions: unknown;
};

export function buildVetoPublicReadout(symbol: string, input: VetoPublicReadoutInput, nowMs = Date.now()) {
  const requested = symbol.trim().toUpperCase();
  if (!VETO_READOUT_SYMBOLS.includes(requested)) return null;
  const checkedAt = new Date(nowMs).toISOString();
  const heartbeat = newest(rows(input.heartbeats).map(row => ({ ...row, event_ts: row["heartbeat_at"] })));
  const heartbeatAt = safe(heartbeat?.["heartbeat_at"], 45);
  const heartbeatVerified = heartbeat?.["status"] === "HEALTHY" &&
    evidenceFresh(heartbeatAt, nowMs, HEARTBEAT_MAX_AGE_MS);
  const state = newest(rows(input.states).filter(row => row["symbol"] === requested));
  const stateAt = safe(state?.["event_ts"], 45);
  const stateLabel = state?.["market_state"];
  const stateVerified = heartbeatVerified &&
    evidenceFresh(stateAt, nowMs, SAFETY_MAX_AGE_MS) &&
    typeof stateLabel === "string" && STATES.has(stateLabel) &&
    stateLabel !== "NO_DATA" &&
    (state?.["data_quality_status"] === "GOOD" || state?.["data_quality_status"] === "DEGRADED") &&
    finiteRange(state?.["data_quality_score"], 0, 100);
  const safeRow = newest(rows(input.safety).filter(row => row["symbol"] === requested));
  const safetyAt = safe(safeRow?.["event_ts"], 45);
  const safetyVerified = stateVerified &&
    evidenceFresh(safetyAt, nowMs, SAFETY_MAX_AGE_MS) &&
    typeof safeRow?.["verdict"] === "string" && VERDICTS.has(safeRow["verdict"] as string) &&
    finiteRange(safeRow?.["safety_score"], 0, 100);
  const allowedAd = rows(input.admissions)
    .filter(row =>
      row["symbol"] === requested &&
      (row["direction"] === "long" || row["direction"] === "short") &&
      typeof row["action"] === "string" && ACTIONS.has(row["action"] as string) &&
      (row["action"] === "WAIT" || row["action"] === "VETO" ||
        row["action"] === (row["direction"] === "long" ? "ENTER_LONG" : "ENTER_SHORT")) &&
      evidenceFresh(row["event_ts"], nowMs, ADMISSION_MAX_AGE_MS, row["expires_at"]) &&
      finiteRange(row["confidence"], 0, 1) && finiteRange(row["evidence_coverage"], 0, 100) &&
      finiteRange(row["score"], 0, 100) &&
      typeof row["model_version"] === "string" &&
      Array.isArray(row["hard_vetoes"]) && Array.isArray(row["review_reasons"]) &&
      !(String(row["action"]).startsWith("ENTER") && (row["hard_vetoes"].length || row["review_reasons"].length))
    );
  // A directional action requires the VETO market-state READY and a non-VETO safety gate.
  // Even then it remains an observed MODEL output, not an executable signal or quote.
  const admits = safetyVerified ? ["long", "short"].flatMap(direction => {
    const row = newest(allowedAd.filter(x => x["direction"] === direction));
    if (!row) return [];
    const restricted = stateLabel !== "READY" ||
      safeRow?.["verdict"] === "VETO" || safeRow?.["verdict"] === "HIGH_RISK";
    const action = String(row["action"]);
    return [{
      direction,
      publishedAction: restricted && action.startsWith("ENTER") ? null : action,
      asOf: safe(row["event_ts"], 45),
      expiresAt: safe(row["expires_at"], 45),
      modelVersion: safe(row["model_version"], 80),
      confidenceOfModelPct: Math.round((row["confidence"] as number) * 10000) / 100,
      evidenceCoveragePct: row["evidence_coverage"],
      // Observed model hurdle, never a forecast or projected return.
      observedNetEdgeBps: publicBps(row["net_edge_bps"], -10_000),
      requiredEdgeBps: publicBps(row["required_edge_bps"], 0),
      reevaluateWhen: boundedReviewNotes(row["reevaluate_when"]),
      reasonCodes: [...boundedCodes(row["hard_vetoes"]), ...boundedCodes(row["review_reasons"])].slice(0, 6),
      suppressedDirectionalAction: restricted && action.startsWith("ENTER"),
    }];
  }) : [];

  return {
    kind: "VETO_PUBLIC_READOUT_V1",
    requestedSymbol: requested,
    checkedAt,
    source: "VETO_PUBLIC_READ_MODELS",
    sourceVerified: Boolean(safetyVerified),
    status: safetyVerified ? "RECENT_PUBLIC_MODEL_EVIDENCE" : "INSUFFICIENT_VERIFIED_EVIDENCE",
    heartbeat: { observedAt: heartbeatAt, verified: Boolean(heartbeatVerified) },
    marketState: {
      asOf: stateAt, verified: Boolean(stateVerified),
      label: stateVerified ? stateLabel : null,
      qualityScore: stateVerified ? state?.["data_quality_score"] : null,
      qualityStatus: stateVerified ? state?.["data_quality_status"] : null,
    },
    marketSafety: {
      asOf: safetyAt, verified: Boolean(safetyVerified),
      verdict: safetyVerified ? safeRow?.["verdict"] : null,
      safetyScore: safetyVerified ? safeRow?.["safety_score"] : null,
      reasonCodes: safetyVerified ? boundedCodes(safeRow?.["reasons"]) : [],
      reevaluateWhen: safetyVerified ? boundedReviewNotes(safeRow?.["reevaluate_when"]) : [],
    },
    publishedModelAdmissions: admits,
    liveExchangeQuoteVerified: false,
    verifiedLiveTradeDecisionAvailable: false,
    authorizesTrade: false,
    reason: !heartbeatVerified ? "WORKER_HEARTBEAT_UNVERIFIED" :
      !stateVerified ? "MARKET_STATE_UNVERIFIED" :
      !safetyVerified ? "MARKET_SAFETY_UNVERIFIED" :
      !admits.length ? "NO_FRESH_PUBLISHED_ADMISSION" : "PUBLIC_MODEL_EVIDENCE_ONLY",
    disclaimer: "Only public VETO worker/model observations, never a verified exchange quote, independent BUY/SELL recommendation, trade admission, account order or performance promise.",
  };
}
