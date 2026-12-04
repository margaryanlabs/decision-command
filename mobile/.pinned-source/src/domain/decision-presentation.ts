import type { TradeAdmissionSnapshot } from "../data/intelligence/use-trade-admission.ts";
import type { EffectiveMarketSafetySnapshot } from "../data/intelligence/use-market-safety.ts";
import {
  ADMISSION_MAX_AGE_MS,
  SAFETY_MAX_AGE_MS,
  confidencePercent,
  evidenceFresh,
  finiteRange,
  latestByKey,
  timestampMs,
} from "./evidence-freshness.ts";

export type DecisionState = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO" | "UNAVAILABLE";
export type DecisionProjection = {
  symbol: string;
  state: DecisionState;
  confidence: number | null;
  observedAt: number;
  expiresAt: number | null;
  evidenceId: string | null;
  source: "ADMISSION" | "MARKET_SAFETY" | "NONE";
  summaryCode: string;
  reasonCodes: string[];
  triggers: string[];
  admission: TradeAdmissionSnapshot | null;
  conflict: boolean;
};

export const admissionKey = (symbol: unknown, direction: unknown) =>
  typeof symbol === "string" && typeof direction === "string" && /^(long|short)$/i.test(direction)
    ? symbol.toUpperCase() + ":" + direction.toUpperCase()
    : "";
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const unavailableTriggers = (summaryCode: string): string[] => {
  if (summaryCode === "CONFLICTING_DIRECTIONS")
    return ["Re-evaluate when one fresh directional admission supersedes the conflict."];
  if (summaryCode === "TRADE_ADMISSION_UNAVAILABLE")
    return ["Re-evaluate on the next fresh Trade Admission snapshot."];
  return ["Re-evaluate when a fresh market quote and Market Safety snapshot are both observed."];
};

export function trustedAdmission(row: TradeAdmissionSnapshot, now: number): boolean {
  if (!row || typeof row !== "object" || timestampMs(row.expires_at) === null) return false;
  if (
    !admissionKey(row.symbol, row.direction) ||
    !evidenceFresh(row.event_ts, now, ADMISSION_MAX_AGE_MS, row.expires_at)
  )
    return false;
  if (
    !finiteRange(row.confidence, 0, 1) ||
    !finiteRange(row.evidence_coverage, 0, 100) ||
    !finiteRange(row.score, 0, 100)
  )
    return false;
  if (
    !["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"].includes(row.action) ||
    typeof row.model_version !== "string" ||
    !row.model_version.trim()
  )
    return false;
  if (!strings(row.hard_vetoes) || !strings(row.review_reasons) || !strings(row.reevaluate_when))
    return false;
  if (
    !row.factors ||
    typeof row.factors !== "object" ||
    Array.isArray(row.factors) ||
    Object.values(row.factors).some((value) => !Number.isFinite(value))
  )
    return false;
  if (row.action.startsWith("ENTER")) {
    if (
      row.action !== "ENTER_" + row.direction.toUpperCase() ||
      row.hard_vetoes.length ||
      row.review_reasons.length
    )
      return false;
  }
  return true;
}

export function unavailableDecision(
  symbol: string,
  summaryCode = "LIVE_DATA_UNAVAILABLE",
): DecisionProjection {
  return {
    symbol,
    state: "UNAVAILABLE",
    confidence: null,
    observedAt: 0,
    expiresAt: null,
    evidenceId: null,
    source: "NONE",
    summaryCode,
    reasonCodes: [summaryCode],
    triggers: unavailableTriggers(summaryCode),
    admission: null,
    conflict: false,
  };
}

/** A display projection only. It never computes a trading signal or grants order authority. */
export function projectDecision(input: {
  symbol: string;
  rows: readonly TradeAdmissionSnapshot[];
  safety: EffectiveMarketSafetySnapshot | undefined;
  safetyTrusted: boolean;
  marketLive: boolean;
  now: number;
}): DecisionProjection {
  const symbol = input.symbol.toUpperCase();
  const safety = input.safety;
  if (
    !input.marketLive ||
    !input.safetyTrusted ||
    !safety ||
    typeof safety.symbol !== "string" ||
    safety.symbol.toUpperCase() !== symbol ||
    safety.execution_gate_override === "INTELLIGENCE_STALE" ||
    !["READY", "WAIT", "OBSERVE", "VETO"].includes(safety.market_state ?? "") ||
    !evidenceFresh(safety.event_ts, input.now, SAFETY_MAX_AGE_MS)
  )
    return unavailableDecision(symbol);

  const observedVerdict = safety.observed_verdict ?? safety.verdict;
  const safetyBlock =
    observedVerdict === "VETO" || observedVerdict === "HIGH_RISK" || safety.market_state === "VETO";
  const safetyWait = safety.market_state === "WAIT" || safety.market_state === "OBSERVE";
  if (safetyBlock || safetyWait) {
    const state = safetyBlock ? "VETO" : "WAIT";
    const gateAt =
      observedVerdict === "VETO" || observedVerdict === "HIGH_RISK"
        ? safety.event_ts
        : (safety.market_state_event_ts ?? safety.event_ts);
    const stateGate = observedVerdict !== "VETO" && observedVerdict !== "HIGH_RISK";
    const gateReasons = stateGate ? (safety.market_state_reasons ?? []) : safety.reasons;
    const gateTriggers = stateGate ? (safety.market_state_triggers ?? []) : safety.reevaluate_when;
    const summaryCode = safetyBlock ? "MARKET_SAFETY_BLOCK" : "MARKET_STATE_" + safety.market_state;
    const triggers = strings(gateTriggers) && gateTriggers.length
      ? gateTriggers
      : ["Re-evaluate on the next fresh Market Safety snapshot."];
    return {
      symbol,
      state,
      confidence: null,
      observedAt: timestampMs(gateAt) ?? 0,
      expiresAt: null,
      evidenceId: [symbol, "SAFETY", gateAt, safety.model_version, state].join(":"),
      source: "MARKET_SAFETY",
      summaryCode,
      reasonCodes: [summaryCode, ...(strings(gateReasons) ? gateReasons : [])],
      triggers,
      admission: null,
      conflict: false,
    };
  }

  const latest = latestByKey(
    input.rows.filter(
      (row) => typeof row.symbol === "string" && row.symbol.toUpperCase() === symbol,
    ),
    (row) => admissionKey(row.symbol, row.direction),
    (row) => row.event_ts,
  );
  const rows = Object.values(latest).filter((row) => trustedAdmission(row, input.now));
  const long = rows.find((row) => row.action === "ENTER_LONG");
  const short = rows.find((row) => row.action === "ENTER_SHORT");
  if (long && short)
    return { ...unavailableDecision(symbol, "CONFLICTING_DIRECTIONS"), conflict: true };
  const newest = (items: TradeAdmissionSnapshot[]) =>
    [...items].sort((a, b) => (timestampMs(b.event_ts) ?? 0) - (timestampMs(a.event_ts) ?? 0))[0];
  // A veto of LONG is not a veto of SHORT. WAIT remains directional evidence.
  const row =
    long ??
    short ??
    newest(rows.filter((item) => item.action === "WAIT")) ??
    newest(rows.filter((item) => item.action === "VETO"));
  if (!row) return unavailableDecision(symbol, "TRADE_ADMISSION_UNAVAILABLE");
  const reasons = [...row.hard_vetoes, ...row.review_reasons];
  const summaryCode =
    reasons[0] ??
    (row.action.startsWith("ENTER") ? "ADMISSION_CONFIRMED" : "WAIT_FOR_CONFIRMATION");
  const triggers = row.reevaluate_when.length
    ? row.reevaluate_when
    : ["Re-evaluate on the next fresh Trade Admission snapshot."];
  return {
    symbol,
    state: row.action,
    confidence: confidencePercent(row.confidence),
    observedAt: timestampMs(row.event_ts) ?? 0,
    expiresAt: timestampMs(row.expires_at),
    evidenceId: [symbol, row.direction, row.event_ts, row.model_version, row.action].join(":"),
    source: "ADMISSION",
    summaryCode,
    reasonCodes: reasons,
    triggers,
    admission: row,
    conflict: false,
  };
}

export type DecisionSessionEvent = {
  id: string;
  symbol: string;
  observedAt: string;
  state: DecisionState;
  confidence: number | null;
  summaryCode: string;
  source: DecisionProjection["source"];
};

export function readSessionEvents(
  value: unknown,
  symbol: string,
  now: number,
): DecisionSessionEvent[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  return value
    .filter((item): item is DecisionSessionEvent => {
      if (!item || typeof item !== "object") return false;
      const event = item as DecisionSessionEvent;
      const timestamp = timestampMs(event.observedAt);
      return (
        event.symbol === symbol &&
        typeof event.id === "string" &&
        typeof event.summaryCode === "string" &&
        ["ADMISSION", "MARKET_SAFETY"].includes(event.source) &&
        ["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"].includes(event.state) &&
        (event.confidence === null || finiteRange(event.confidence, 0, 100)) &&
        timestamp !== null &&
        timestamp <= now + 1_000 &&
        now - timestamp < 24 * 60 * 60 * 1_000
      );
    })
    .filter((event) => {
      if (seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    })
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt))
    .slice(-24);
}

export function appendDecisionEvent(
  events: DecisionSessionEvent[],
  decision: DecisionProjection,
): DecisionSessionEvent[] {
  if (!decision.evidenceId || !decision.observedAt || decision.state === "UNAVAILABLE")
    return events;
  const last = events.at(-1);
  if (
    events.some((event) => event.id === decision.evidenceId) ||
    (last && Date.parse(last.observedAt) >= decision.observedAt)
  )
    return events;
  // Persist actual decision changes, not price ticks or an invented activity heartbeat.
  if (
    last?.state === decision.state &&
    last.confidence === decision.confidence &&
    last.summaryCode === decision.summaryCode &&
    last.source === decision.source
  )
    return events;
  return [
    ...events,
    {
      id: decision.evidenceId,
      symbol: decision.symbol,
      observedAt: new Date(decision.observedAt).toISOString(),
      state: decision.state,
      confidence: decision.confidence,
      summaryCode: decision.summaryCode,
      source: decision.source,
    },
  ].slice(-24);
}
