import { useEffect, useMemo, useState } from "react";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useTradeAdmission, type TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import { useLiveMarkets } from "@/data/market/use-live-markets";

export type VetoLiveDecisionState = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO" | "UNAVAILABLE";

export type VetoLiveTimelineEvent = {
  id: string;
  observedAt: string;
  state: VetoLiveDecisionState;
  confidence: number | null;
  summaryCode: string;
};

export type VetoLiveSnapshot = {
  symbol: string;
  state: VetoLiveDecisionState;
  confidence: number | null;
  price: number | null;
  updatedAt: number;
  isLive: boolean;
  evidenceCoverage: number | null;
  safetyScore: number | null;
  safetyVerdict: string | null;
  summaryCode: string;
  reasonCodes: string[];
  nextTrigger: string | null;
  modelVersion: string | null;
  dataStatus: string;
};

const SESSION_KEY = "veto-live-btc-timeline-v1";
const MAX_SESSION_EVENTS = 12;

const asPercent = (value: number | null | undefined) => {
  if (value == null || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, value <= 1 ? value * 100 : value));
};

const newest = (rows: TradeAdmissionSnapshot[]) =>
  [...rows].sort((a, b) => new Date(b.event_ts).getTime() - new Date(a.event_ts).getTime())[0];

function deriveState(rows: TradeAdmissionSnapshot[], safetyVerdict: string | undefined): VetoLiveDecisionState {
  if (safetyVerdict === "VETO" || safetyVerdict === "HIGH_RISK") return "VETO";
  if (!rows.length) return "UNAVAILABLE";
  const entries = rows
    .filter((row) => row.candidate_action === "ENTER_LONG" || row.candidate_action === "ENTER_SHORT")
    .sort((a, b) => (asPercent(b.confidence) ?? 0) - (asPercent(a.confidence) ?? 0));
  if (entries[0]) return entries[0].candidate_action;
  if (rows.every((row) => row.candidate_action === "VETO")) return "VETO";
  return "WAIT";
}

function deriveSummaryCode(state: VetoLiveDecisionState, row: TradeAdmissionSnapshot | undefined, safetyVerdict: string | undefined) {
  if (state === "UNAVAILABLE") return "LIVE_DATA_UNAVAILABLE";
  if (safetyVerdict === "VETO" || safetyVerdict === "HIGH_RISK") return "MARKET_SAFETY_BLOCK";
  if (row?.hard_vetoes?.length) return row.hard_vetoes[0];
  if (row?.review_reasons?.length) return row.review_reasons[0];
  if (state === "ENTER_LONG" || state === "ENTER_SHORT") return "ADMISSION_CONFIRMED";
  return "WAIT_FOR_CONFIRMATION";
}

export function useVetoLive(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const markets = useLiveMarkets([upper]);
  const admission = useTradeAdmission();
  const safety = useMarketSafety();
  const [timeline, setTimeline] = useState<VetoLiveTimelineEvent[]>([]);

  const snapshot = useMemo<VetoLiveSnapshot>(() => {
    const market = markets.bySymbol[upper];
    const safetyRow = safety.bySymbol[upper];
    const rows = admission.rows.filter((row) => row.symbol.toUpperCase() === upper);
    const trustedRows = rows.filter((row) => admission.trustedByKey[admission.keyFor(row.symbol, row.direction)]);
    const selectedRows = trustedRows.length ? trustedRows : [];
    const representative = newest(selectedRows);
    const state = safety.trusted && markets.isLive ? deriveState(selectedRows, safetyRow?.verdict) : "UNAVAILABLE";
    const confidence = state === "UNAVAILABLE" ? null : asPercent(representative?.confidence ?? null);
    const updatedAtCandidates = [
      markets.updatedAt || 0,
      safety.updatedAt || 0,
      admission.updatedAt || 0,
    ].filter(Boolean);
    const summaryCode = deriveSummaryCode(state, representative, safetyRow?.verdict);
    const reasonCodes = representative
      ? [...representative.hard_vetoes, ...representative.review_reasons].slice(0, 4)
      : safetyRow?.reasons?.slice(0, 4) ?? [];
    const nextTrigger = representative?.reevaluate_when?.[0] ?? safetyRow?.reevaluate_when?.[0] ?? null;

    return {
      symbol: upper,
      state,
      confidence,
      price: market?.price && market.price > 0 ? market.price : null,
      updatedAt: updatedAtCandidates.length ? Math.max(...updatedAtCandidates) : 0,
      isLive: state !== "UNAVAILABLE" && markets.isLive && safety.trusted && trustedRows.length > 0,
      evidenceCoverage: representative ? asPercent(representative.evidence_coverage) : null,
      safetyScore: safetyRow?.safety_score ?? null,
      safetyVerdict: safetyRow?.verdict ?? null,
      summaryCode,
      reasonCodes,
      nextTrigger,
      modelVersion: representative?.model_version ?? safetyRow?.model_version ?? null,
      dataStatus: `${markets.connection}/${safety.status}/${admission.status}`,
    };
  }, [admission, markets, safety, upper]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.sessionStorage.getItem(SESSION_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as VetoLiveTimelineEvent[];
        if (Array.isArray(parsed)) setTimeline(parsed.slice(-MAX_SESSION_EVENTS));
      }
    } catch {
      // Session history is optional; live evidence remains authoritative.
    }
  }, []);

  useEffect(() => {
    if (!snapshot.isLive || !snapshot.updatedAt) return;
    const event: VetoLiveTimelineEvent = {
      id: `${snapshot.state}:${Math.round(snapshot.confidence ?? -1)}:${snapshot.summaryCode}`,
      observedAt: new Date(snapshot.updatedAt).toISOString(),
      state: snapshot.state,
      confidence: snapshot.confidence,
      summaryCode: snapshot.summaryCode,
    };
    setTimeline((current) => {
      const last = current[current.length - 1];
      if (last?.id === event.id) return current;
      const next = [...current, event].slice(-MAX_SESSION_EVENTS);
      try {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
      } catch {
        // Storage failure must never affect the public live surface.
      }
      return next;
    });
  }, [snapshot.confidence, snapshot.isLive, snapshot.state, snapshot.summaryCode, snapshot.updatedAt]);

  return { snapshot, timeline };
}
