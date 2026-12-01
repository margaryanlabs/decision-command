import { useEffect, useMemo, useState } from "react";
import { useMarketSafety } from "./use-market-safety";
import { useTradeAdmission, type TradeAdmissionSnapshot } from "./use-trade-admission";
import { useLiveDecisionHistory } from "./use-live-decision-history";
import { useLiveMarkets, type MarketDisplayState } from "@/data/market/use-live-markets";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { scorePercent, timestampMs } from "@/domain/evidence-freshness";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import {
  appendDecisionEvent,
  projectDecision,
  readSessionEvents,
  type DecisionProjection,
  type DecisionSessionEvent,
  type DecisionState,
} from "@/domain/decision-presentation";

export type VetoLiveDecisionState = DecisionState;
export type VetoEvidencePhase = "LIVE" | "CONNECTING" | "STALE" | "DEGRADED" | "UNAVAILABLE";

/** Presentation-only health of the evidence chain. It never changes admission authority. */
export function evidencePhaseFor({
  isLive,
  hydrating,
  priceState,
  safetyStatus,
  admissionStatus,
}: {
  isLive: boolean;
  hydrating: boolean;
  priceState: MarketDisplayState;
  safetyStatus: string;
  admissionStatus: string;
}): VetoEvidencePhase {
  if (isLive) return "LIVE";
  if (hydrating) return "CONNECTING";
  const states = [priceState, safetyStatus, admissionStatus];
  if (states.some((state) => ["ERROR", "DEGRADED", "OFFLINE", "MISSING_ENV"].includes(state)))
    return "DEGRADED";
  if (states.includes("STALE")) return "STALE";
  return "UNAVAILABLE";
}
export type VetoLiveTimelineEvent = DecisionSessionEvent;
type CachedDecisionSnapshot = Pick<
  VetoLiveSnapshot,
  | "symbol"
  | "state"
  | "confidence"
  | "price"
  | "change24h"
  | "updatedAt"
  | "priceUpdatedAt"
  | "priceState"
  | "evidenceCoverage"
  | "contextCoverage"
  | "contextSourceCount"
  | "contextMissing"
  | "safetyScore"
  | "safetyVerdict"
  | "summaryCode"
  | "reasonCodes"
  | "nextTrigger"
  | "modelVersion"
  | "dataStatus"
  | "decision"
  | "descriptiveAdmission"
  | "directionalAdmissions"
  | "dataIntegrity"
  | "integrity"
  | "marketState"
>;

const DECISION_CACHE_PREFIX = "veto:last-verified:v3:";

function readCachedDecision(symbol: string): CachedDecisionSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DECISION_CACHE_PREFIX + symbol.toUpperCase());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedDecisionSnapshot;
    if (!parsed || parsed.symbol?.toUpperCase() !== symbol.toUpperCase()) return null;
    if (!parsed.updatedAt || parsed.state === "UNAVAILABLE") return null;
    // Never resurrect very old decisions as if they still matter.
    if (Date.now() - parsed.updatedAt > 6 * 60 * 60 * 1000) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedDecision(snapshot: VetoLiveSnapshot) {
  if (typeof window === "undefined" || !snapshot.isLive || !snapshot.updatedAt) return;
  try {
    const {
      hydrating: _hydrating,
      isLive: _isLive,
      ...persisted
    } = snapshot;
    window.localStorage.setItem(
      DECISION_CACHE_PREFIX + snapshot.symbol.toUpperCase(),
      JSON.stringify(persisted satisfies CachedDecisionSnapshot),
    );
  } catch {
    /* Cache is presentation-only. It never authorizes a decision. */
  }
}

export type VetoLiveSnapshot = {
  symbol: string;
  state: DecisionState;
  confidence: number | null;
  price: number | null;
  change24h: number | null;
  updatedAt: number;
  priceUpdatedAt: number | null;
  priceState: MarketDisplayState;
  isLive: boolean;
  hydrating: boolean;
  evidencePhase: VetoEvidencePhase;
  evidenceCoverage: number | null;
  contextCoverage: number | null;
  contextSourceCount: number | null;
  contextMissing: string[];
  safetyScore: number | null;
  safetyVerdict: string | null;
  summaryCode: string;
  reasonCodes: string[];
  nextTrigger: string | null;
  modelVersion: string | null;
  dataStatus: string;
  decision: DecisionProjection;
  descriptiveAdmission: TradeAdmissionSnapshot | null;
  directionalAdmissions: TradeAdmissionSnapshot[];
  dataIntegrity: number | null;
  integrity: { feed: number | null; time: number | null; venues: number | null };
  marketState: string | null;
};

const admissionsForSymbol = (rows: TradeAdmissionSnapshot[], symbol: string) =>
  rows
    .filter((row) => row.symbol.toUpperCase() === symbol)
    .slice()
    .sort((a, b) => {
      const timeDelta = (timestampMs(b.event_ts) ?? 0) - (timestampMs(a.event_ts) ?? 0);
      if (timeDelta !== 0) return timeDelta;
      return a.direction.localeCompare(b.direction);
    });

export function useDecisionRadar(symbols: string[] = [...PRODUCTION_DECISION_SYMBOLS]) {
  const symbolKey = symbols.map((symbol) => symbol.toUpperCase()).sort().join(",");
  const [cachedBySymbol, setCachedBySymbol] = useState<Record<string, CachedDecisionSnapshot | null>>(
    () => Object.fromEntries(
      symbols.map((symbol) => [symbol.toUpperCase(), readCachedDecision(symbol)]),
    ),
  );
  const markets = useLiveMarkets(symbols);
  const admission = useTradeAdmission();
  const safety = useMarketSafety();
  const now = useEvidenceClock();
  const hydrating =
    markets.connection === "CONNECTING" || safety.status === "CONNECTING" || admission.status === "CONNECTING";
  const trustedAdmissionRows = admission.rows.filter(
    (row) => admission.trustedByKey[admission.keyFor(row.symbol, row.direction)],
  );
  const liveSnapshots: VetoLiveSnapshot[] = symbols.map((symbol) => {
    const upper = symbol.toUpperCase();
    const market = markets.bySymbol[upper];
    const priceState = markets.statusBySymbol[upper] ?? (hydrating ? "LOADING" : "UNAVAILABLE");
    const displayMarket = priceState === "LIVE" || priceState === "STALE";
    const safetyRow = safety.bySymbol[upper];
    const stateRow = safety.marketState.find((row) => row.symbol.toUpperCase() === upper);
    const safetyTrusted = safety.trustedBySymbol[upper] === true;
    const marketLive = markets.trustedBySymbol[upper] === true;
    const directionalAdmissions = admissionsForSymbol(trustedAdmissionRows, upper);
    const projected = projectDecision({
      symbol: upper,
      rows: trustedAdmissionRows,
      safety: safetyRow,
      safetyTrusted,
      marketLive,
      now,
    });
    // A fresh NO_DATA observation is not a missing frontend state. It is the
    // engine's explicit warm-up/fail-closed state and must remain visible as VETO.
    const decision: DecisionProjection =
      safetyTrusted && marketLive && stateRow?.market_state === "NO_DATA"
        ? {
            symbol: upper,
            state: "VETO",
            confidence: null,
            observedAt: timestampMs(stateRow.event_ts) ?? 0,
            expiresAt: null,
            evidenceId: [upper, "MARKET_STATE", stateRow.event_ts, "NO_DATA"].join(":"),
            source: "MARKET_SAFETY",
            summaryCode: "MARKET_STATE_NO_DATA",
            reasonCodes: ["MARKET_STATE_NO_DATA", ...(stateRow.reasons ?? [])],
            triggers:
              stateRow.reevaluate_when?.length
                ? stateRow.reevaluate_when
                : ["Re-evaluate when fresh market evidence completes warm-up."],
            admission: null,
            conflict: false,
          }
        : projected;
    // Only the admission that actually owns the projected decision is allowed
    // to populate singular decision fields. Directional evidence remains
    // available separately and is never collapsed by timestamp ties.
    const descriptiveAdmission = decision.admission ?? null;
    const integrityAvailable = safetyTrusted && stateRow && stateRow.market_state !== "NO_DATA";
    const context = descriptiveAdmission?.external_context;
    return {
      symbol: upper,
      state: decision.state,
      confidence: decision.confidence,
      price: displayMarket ? (market?.price ?? null) : null,
      change24h: displayMarket ? (market?.change24h ?? null) : null,
      updatedAt: decision.observedAt,
      priceUpdatedAt: displayMarket ? (market?.provenance?.priceObservedAt ?? null) : null,
      priceState,
      isLive: decision.state !== "UNAVAILABLE",
      hydrating,
      evidencePhase: evidencePhaseFor({
        isLive: decision.state !== "UNAVAILABLE",
        hydrating,
        priceState,
        safetyStatus: safety.status,
        admissionStatus: admission.status,
      }),
      evidenceCoverage: descriptiveAdmission ? scorePercent(descriptiveAdmission.evidence_coverage) : null,
      contextCoverage: typeof context?.coverage === "number" ? scorePercent(context.coverage) : null,
      contextSourceCount: typeof context?.source_count === "number" ? context.source_count : null,
      contextMissing: Array.isArray(context?.missing) ? context.missing : [],
      safetyScore: safetyTrusted ? scorePercent(safetyRow?.safety_score) : null,
      safetyVerdict: safetyTrusted
        ? (safetyRow?.observed_verdict ?? safetyRow?.verdict ?? null)
        : null,
      summaryCode: decision.summaryCode,
      reasonCodes: decision.reasonCodes,
      nextTrigger: decision.triggers[0] ?? null,
      modelVersion:
        decision.admission?.model_version ??
        (decision.source === "MARKET_SAFETY" ? (safetyRow?.model_version ?? null) : null),
      dataStatus: [priceState, safety.status, admission.status].join("/"),
      decision,
      descriptiveAdmission,
      directionalAdmissions,
      dataIntegrity: integrityAvailable ? scorePercent(stateRow.data_quality_score) : null,
      integrity: {
        feed: integrityAvailable ? scorePercent(stateRow.feed_integrity_score) : null,
        time: integrityAvailable ? scorePercent(stateRow.time_integrity_score) : null,
        venues: integrityAvailable ? scorePercent(stateRow.venue_health_score) : null,
      },
      marketState: safetyTrusted ? (stateRow?.market_state ?? null) : null,
    };
  });
  useEffect(() => {
    setCachedBySymbol(
      Object.fromEntries(symbols.map((symbol) => [symbol.toUpperCase(), readCachedDecision(symbol)])),
    );
  }, [symbolKey]);

  useEffect(() => {
    for (const snapshot of liveSnapshots) {
      if (snapshot.isLive) writeCachedDecision(snapshot);
    }
  }, [liveSnapshots]);

  const snapshots: VetoLiveSnapshot[] = liveSnapshots.map((snapshot) => {
    if (snapshot.isLive || !snapshot.hydrating) return snapshot;
    const cached = cachedBySymbol[snapshot.symbol];
    if (!cached) return snapshot;
    return {
      ...cached,
      symbol: snapshot.symbol,
      isLive: false,
      hydrating: true,
      evidencePhase: "CONNECTING",
      dataStatus: "RESTORING_LAST_VERIFIED",
      price: snapshot.price ?? cached.price,
      change24h: snapshot.change24h ?? cached.change24h,
      priceUpdatedAt: snapshot.priceUpdatedAt ?? cached.priceUpdatedAt,
      // A persisted quote is only context after reconnect; cached LIVE must never be resurrected as fresh.
      priceState: snapshot.priceState === "LIVE" ? "LIVE" : (snapshot.price ?? cached.price) !== null ? "STALE" : snapshot.priceState,
    };
  });

  return {
    snapshots,
    bySymbol: Object.fromEntries(snapshots.map((snapshot) => [snapshot.symbol, snapshot])),
    markets,
    admission,
    safety,
    now,
  };
}

export function useDecisionPulse(snapshots: VetoLiveSnapshot[]) {
  const symbolList = snapshots.map((snapshot) => snapshot.symbol);
  const symbols = [...symbolList].sort().join(",");
  const serverHistory = useLiveDecisionHistory(symbolList);
  const [history, setHistory] = useState<Record<string, DecisionSessionEvent[]>>({});
  const [loaded, setLoaded] = useState("");

  useEffect(() => {
    const next: Record<string, DecisionSessionEvent[]> = {};
    for (const symbol of symbols.split(",").filter(Boolean)) {
      try {
        next[symbol] = readSessionEvents(
          JSON.parse(sessionStorage.getItem("veto:decision-pulse:v2:" + symbol) ?? "[]"),
          symbol,
          Date.now(),
        );
      } catch {
        next[symbol] = [];
      }
    }
    setHistory(next);
    setLoaded(symbols);
  }, [symbols]);

  useEffect(() => {
    if (loaded !== symbols) return;
    setHistory((current) => {
      const next = { ...current };
      let changed = false;
      for (const { decision } of snapshots) {
        const previous = current[decision.symbol] ?? [];
        const events = appendDecisionEvent(previous, decision);
        if (events !== previous) {
          next[decision.symbol] = events;
          changed = true;
        }
      }
      return changed ? next : current;
    });
  }, [snapshots, loaded, symbols]);

  useEffect(() => {
    if (loaded !== symbols) return;
    for (const symbol of symbols.split(",").filter(Boolean)) {
      try {
        sessionStorage.setItem(
          "veto:decision-pulse:v2:" + symbol,
          JSON.stringify(history[symbol] ?? []),
        );
      } catch {
        /* Optional browser history never authorizes a current decision. */
      }
    }
  }, [history, loaded, symbols]);

  return useMemo(() => {
    const merged = new Map<string, DecisionSessionEvent>();
    for (const event of serverHistory.events) merged.set(event.id, event);
    for (const event of Object.values(history).flat()) merged.set(event.id, event);
    return [...merged.values()]
      .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt))
      .slice(-160);
  }, [history, serverHistory.events]);
}

export function useVetoLive(symbol = "BTC") {
  const radar = useDecisionRadar([symbol.toUpperCase()]);
  const timeline = useDecisionPulse(radar.snapshots);
  return { snapshot: radar.snapshots[0]!, timeline };
}
