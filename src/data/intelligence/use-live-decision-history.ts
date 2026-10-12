import { useMemo } from "react";
import { usePublicEvidence } from "./use-public-evidence";
import { confidencePoints } from "@/domain/instrument-identity";
import type { DecisionSessionEvent, DecisionState } from "@/domain/decision-presentation";

export type LiveDecisionHistoryRow = {
  proof_id: string;
  symbol: string;
  observed_at: string;
  decision: string;
  confidence: number | null;
  summary_code: string;
  model_version: string | null;
  source_reference: string;
};

const DECISION_STATES: DecisionState[] = ["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"];

function validDecisionState(value: string): value is DecisionState {
  return DECISION_STATES.includes(value as DecisionState);
}

export function useLiveDecisionHistory(symbols: string[]) {
  const symbolKey = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))].sort().join(",");
  const stableSymbols = useMemo(() => (symbolKey ? symbolKey.split(",") : []), [symbolKey]);
  // Historical proofs are secondary; do not repeatedly scan the entire multi-month ledger.
  const since = useMemo(() => new Date(Date.now() - 6 * 60 * 60_000).toISOString(), [symbolKey]);
  const filter = stableSymbols.length === 1
    ? `&symbol=eq.${stableSymbols[0]}`
    : stableSymbols.length ? `&symbol=in.(${stableSymbols.join(",")})` : "";
  const source = usePublicEvidence<LiveDecisionHistoryRow>(
    `/veto_live_decision_history?select=proof_id,symbol,observed_at,decision,confidence,summary_code,model_version,source_reference${filter}&observed_at=gte.${encodeURIComponent(since)}&order=observed_at.desc&limit=40`,
    60_000,
  );

  const events = useMemo<DecisionSessionEvent[]>(
    () =>
      source.rows
        .filter(
          (row) =>
            typeof row.proof_id === "string" &&
            typeof row.symbol === "string" &&
            typeof row.observed_at === "string" &&
            typeof row.summary_code === "string" &&
            validDecisionState(row.decision) &&
            Number.isFinite(Date.parse(row.observed_at)),
        )
        .map((row) => ({
          id: `server:${row.proof_id}`,
          symbol: row.symbol.toUpperCase(),
          observedAt: new Date(row.observed_at).toISOString(),
          state: row.decision as DecisionState,
          confidence: row.confidence == null ? null : confidencePoints(row.confidence),
          summaryCode: row.summary_code,
          source:
            row.model_version || row.source_reference?.includes("decision:")
              ? ("ADMISSION" as const)
              : ("MARKET_SAFETY" as const),
        }))
        .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt)),
    [source.rows],
  );

  return { ...source, events };
}
