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

type ResolvedLiveDecision = {
  state: VetoLiveDecisionState;
  representative?: TradeAdmissionSnapshot;
  conflict: boolean;
};

function resolveCanonicalDecision(
  rows: TradeAdmissionSnapshot[],
  safetyVerdict: string | undefined,
): ResolvedLiveDecision {
  if (safetyVerdict === "VETO" || safetyVerdict === "HIGH_RISK") {
    return { state: "VETO", representative: newest(rows), conflict: false };
  }
  if (!rows.length) return { state: "UNAVAILABLE", conflict: false };

  // LIVE must expose the canonical Admission action, never the pre-governor candidate_action.
  const longEnter = rows.find((row) => row.action === "ENTER_LONG");
  const shortEnter = rows.find((row) => row.action === "ENTER_SHORT");
  if (longEnter && shortEnter) {
    // Conflicting canonical entries are not a public ENTER state. Fail closed to WAIT.
    return {
      state: "WAIT",
      representative: newest([longEnter, shortEnter]),
      conflict: true,
    };
  }
  if (longEnter) return { state: "ENTER_LONG", representative: longEnter, conflict: false };
  if (shortEnter) return { state: "ENTER_SHORT", representative: shortEnter, conflict: false };

  const vetoRows = rows.filter((row) => row.action === "VETO");
  if (vetoRows.length === rows.length) {
    return { state: "VETO", representative: newest(vetoRows), conflict: false };
  }

  const waitRows = rows.filter((row) => row.action === "WAIT");
  return {
    state: "WAIT",
    representative: newest(waitRows.length ? waitRows : rows),
    conflict: false,
  };
}

function deriveSummaryCode(
  state: VetoLiveDecisionState,
  row: TradeAdmissionSnapshot | undefined,
  safetyVerdict: string | undefined,
  conflict: boolean,
) {
  if (state === "UNAVAILABLE") return "LIVE_DATA_UNAVAILABLE";
  if (safetyVerdict === "VETO" || safetyVerdict === "HIGH_RISK") return "MARKET_SAFETY_BLOCK";
  if (conflict) return "CANONICAL_DIRECTION_CONFLICT";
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
    const resolved = safety.trusted && markets.isLive
      ? resolveCanonicalDecision(selectedRows, safetyRow?.verdict)
      : { state: "UNAVAILABLE" as const, representative: undefined, conflict: false };
    const representative = resolved.representative;
    const confidence = resolved.state === "UNAVAILABLE" ? null : asPercent(representative?.confidence ?? null);
    const updatedAtCandidates = [
      markets.updatedAt || 0,
      safety.updatedAt || 0,
      admission.updatedAt || 0,
    ].filter(Boolean);
    const summaryCode = deriveSummaryCode(resolved.state, representative, safetyRow?.verdict, resolved.conflict);
    const reasonCodes = resolved.conflict
      ? ["CANONICAL_DIRECTION_CONFLICT"]
      : representative
        ? [...representative.hard_vetoes, ...representative.review_reasons].slice(0, 4)
        : safetyRow?.reasons?.slice(0, 4) ?? [];
    const nextTrigger = representative?.reevaluate_when?.[0] ?? safetyRow?.reevaluate_when?.[0] ?? null;

    return {
      symbol: upper,
      state: resolved.state,
      confidence,
      price: market?.price && market.price > 0 ? market.price : null,
      updatedAt: updatedAtCandidates.length ? Math.max(...updatedAtCandidates) : 0,
      isLive: resolved.state !== "UNAVAILABLE" && markets.isLive && safety.trusted && trustedRows.length > 0,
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
