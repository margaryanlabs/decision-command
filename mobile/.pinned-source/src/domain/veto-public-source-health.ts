/**
 * Public, evidence-checked market-state HEALTH summary, never a trade decision.
 * The only valid upstream is the two ALREADY PUBLIC guest read models.
 * This output intentionally omits portfolio data, raw tick/quote data and PnL.
 */
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";
import { evidenceFresh, finiteRange, HEARTBEAT_MAX_AGE_MS, SAFETY_MAX_AGE_MS, timestampMs } from "./evidence-freshness.ts";

type SourceRow = Record<string, unknown>;
const allowedStates = new Set(["WAIT", "VETO", "OBSERVE", "READY", "NO_DATA"]);
const allowedQualities = new Set(["GOOD", "DEGRADED"]);
const rowList = (value: unknown, max: number): SourceRow[] | null =>
  Array.isArray(value) && value.length <= max && value.every(x => x != null && typeof x === "object" && !Array.isArray(x))
    ? value as SourceRow[] : null;
const safeTime = (value: unknown): string | null => timestampMs(value) === null ? null : value as string;
const safeStatus = (value: unknown): string => typeof value === "string" ? value.slice(0, 32) : "";

export function summarizePublicMarketHealth(payload: unknown, nowMs: number) {
  if (!Number.isFinite(nowMs) || nowMs <= 0 || payload == null || typeof payload !== "object" || Array.isArray(payload)) return null;
  const body = payload as Record<string, unknown>;
  const heartbeats = rowList(body["heartbeats"], 5);
  const states = rowList(body["states"], 25);
  if (!heartbeats || !states) return null;
  const heartbeat = [...heartbeats].sort((a,b) => (timestampMs(b["heartbeat_at"]) ?? 0) - (timestampMs(a["heartbeat_at"]) ?? 0))[0];
  const heartbeatAt = safeTime(heartbeat?.["heartbeat_at"]);
  const workerStatus = safeStatus(heartbeat?.["status"]);
  const workerHealthy = workerStatus === "HEALTHY" && evidenceFresh(heartbeatAt, nowMs, HEARTBEAT_MAX_AGE_MS);
  const lastMarketEventAt = safeTime(heartbeat?.["last_market_event_at"]);
  const lastSignalAt = safeTime(heartbeat?.["last_signal_at"]);
  const summaries = PRODUCTION_DECISION_SYMBOLS.map(symbol => {
    const observations = states.filter(row => typeof row["symbol"] === "string" && row["symbol"].toUpperCase() === symbol);
    const latest = observations.sort((a,b)=>(timestampMs(b["event_ts"])??-1)-(timestampMs(a["event_ts"])??-1))[0];
    const observedAt = safeTime(latest?.["event_ts"]);
    const state = safeStatus(latest?.["market_state"]);
    const quality = safeStatus(latest?.["data_quality_status"]);
    const qualityScore = latest?.["data_quality_score"];
    const dated = observedAt !== null && evidenceFresh(observedAt,nowMs,SAFETY_MAX_AGE_MS);
    const usableQuality = finiteRange(qualityScore,0,100) && allowedQualities.has(quality);
    const validState = allowedStates.has(state);
    const confirmedNoData = workerHealthy && dated && state === "NO_DATA";
    const stateVerified = workerHealthy && dated && usableQuality && validState && state !== "NO_DATA";
    const reason = !workerHealthy ? "WORKER_NOT_VERIFIED" :
      !latest ? "NO_PUBLISHED_STATE" :
      !observedAt ? "INVALID_EVENT_TIMESTAMP" :
      !dated ? "STATE_STALE_OR_FUTURE" :
      state === "NO_DATA" ? "OBSERVED_NO_DATA" :
      !validState || !usableQuality ? "INVALID_STATE_OR_QUALITY" :
      "RECENT_PUBLISHED_MARKET_STATE";
    return {
      symbol, observedAt,
      freshness: stateVerified ? "RECENT_STATE" : confirmedNoData ? "OBSERVED_NO_DATA" : "NOT_VERIFIED",
      marketState: stateVerified ? state : confirmedNoData ? "NO_DATA" : null,
      dataQualityStatus: stateVerified ? quality : null,
      dataQualityScore: stateVerified ? qualityScore as number : null,
      reason,
      isCurrentMarketStateVerified: stateVerified,
      isExchangeQuoteVerified: false,
      isTradeAdmission: false,
    };
  });
  const recentCount = summaries.filter(s=>s.isCurrentMarketStateVerified).length;
  const noDataCount = summaries.filter(s=>s.freshness === "OBSERVED_NO_DATA").length;
  return {
    kind: "VETO_PUBLIC_MARKET_STATE_HEALTH",
    checkedAt: new Date(nowMs).toISOString(),
    source: "VETO_PUBLIC_READ_MODELS",
    isExchangeQuoteFeed: false,
    isTradingSignal: false,
    authorizesTrade: false,
    disclaimer: "A recent market-state evaluation is not a verified exchange quote or BUY/SELL decision. Independently validate market prices, provenance, and all trade-admission gates.",
    runtime: {
      status: workerHealthy ? "RECENT_HEARTBEAT" : "NOT_VERIFIED",
      lastHeartbeatAt: heartbeatAt,
      lastMarketEventAt,
      lastSignalAt,
      isHeartbeatVerified: workerHealthy,
    },
    coverage: { configuredAssets: PRODUCTION_DECISION_SYMBOLS.length, recentMarketStates: recentCount, observedNoData: noDataCount,
      status: recentCount === PRODUCTION_DECISION_SYMBOLS.length ? "ALL_RECENT" : recentCount ? "PARTIAL" : "UNAVAILABLE" },
    assets: summaries,
  };
}
