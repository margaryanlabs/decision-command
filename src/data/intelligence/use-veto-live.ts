import { useEffect, useMemo, useState } from "react";
import { useMarketSafety } from "./use-market-safety";
import { useTradeAdmission } from "./use-trade-admission";
import { useLiveDecisionHistory } from "./use-live-decision-history";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { scorePercent } from "@/domain/evidence-freshness";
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
export type VetoLiveTimelineEvent = DecisionSessionEvent;
export type VetoLiveSnapshot = {
  symbol: string;
  state: DecisionState;
  confidence: number | null;
  price: number | null;
  change24h: number | null;
  updatedAt: number;
  priceUpdatedAt: number | null;
  isLive: boolean;
  evidenceCoverage: number | null;
  safetyScore: number | null;
  safetyVerdict: string | null;
  summaryCode: string;
  reasonCodes: string[];
  nextTrigger: string | null;
  modelVersion: string | null;
  dataStatus: string;
  decision: DecisionProjection;
  dataIntegrity: number | null;
  integrity: { feed: number | null; time: number | null; venues: number | null };
  marketState: string | null;
};

export function useDecisionRadar(symbols: string[] = [...PRODUCTION_DECISION_SYMBOLS]) {
  const markets = useLiveMarkets(symbols);
  const admission = useTradeAdmission();
  const safety = useMarketSafety();
  const now = useEvidenceClock();
  const snapshots: VetoLiveSnapshot[] = symbols.map((symbol) => {
    const upper = symbol.toUpperCase();
    const market = markets.bySymbol[upper];
    const safetyRow = safety.bySymbol[upper];
    const stateRow = safety.marketState.find((row) => row.symbol.toUpperCase() === upper);
    const safetyTrusted = safety.trustedBySymbol[upper] === true;
    const marketLive = markets.trustedBySymbol[upper] === true;
    const rows = admission.rows.filter(
      (row) => admission.trustedByKey[admission.keyFor(row.symbol, row.direction)],
    );
    const decision = projectDecision({
      symbol: upper,
      rows,
      safety: safetyRow,
      safetyTrusted,
      marketLive,
      now,
    });
    const row = decision.admission;
    const integrityAvailable = safetyTrusted && stateRow && stateRow.market_state !== "NO_DATA";
    return {
      symbol: upper,
      state: decision.state,
      confidence: decision.confidence,
      price: marketLive ? (market?.price ?? null) : null,
      change24h: marketLive ? (market?.change24h ?? null) : null,
      updatedAt: decision.observedAt,
      priceUpdatedAt: marketLive ? (market?.provenance?.priceObservedAt ?? null) : null,
      isLive: decision.state !== "UNAVAILABLE",
      evidenceCoverage: row ? scorePercent(row.evidence_coverage) : null,
      safetyScore: safetyTrusted ? scorePercent(safetyRow?.safety_score) : null,
      safetyVerdict: safetyTrusted
        ? (safetyRow?.observed_verdict ?? safetyRow?.verdict ?? null)
        : null,
      summaryCode: decision.summaryCode,
      reasonCodes: decision.reasonCodes,
      nextTrigger: decision.triggers[0] ?? null,
      modelVersion:
        row?.model_version ??
        (decision.source === "MARKET_SAFETY" ? (safetyRow?.model_version ?? null) : null),
      dataStatus: [markets.connection, safety.status, admission.status].join("/"),
      decision,
      dataIntegrity: integrityAvailable ? scorePercent(stateRow.data_quality_score) : null,
      integrity: {
        feed: integrityAvailable ? scorePercent(stateRow.feed_integrity_score) : null,
        time: integrityAvailable ? scorePercent(stateRow.time_integrity_score) : null,
        venues: integrityAvailable ? scorePercent(stateRow.venue_health_score) : null,
      },
      marketState: safetyTrusted ? (stateRow?.market_state ?? null) : null,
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

  // The evidence identity comes from the engine observation, never from a quote refresh.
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
