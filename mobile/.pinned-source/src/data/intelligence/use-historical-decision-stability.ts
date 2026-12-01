import {useMemo} from "react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {
  HISTORICAL_ASSETS, HISTORICAL_SNAPSHOT_LIMIT, HISTORICAL_TRANSITION_LIMIT,
  studyHistoricalSnapshots, studyHistoricalTransitions,
  type HistoricalRawEvent,
} from "@/domain/historical-decision-stability";

const FIELDS = "proof_slug,symbol,observed_at,event_kind,decision,previous_decision,evidence_coverage,model_version,summary_code";
export function useHistoricalDecisionStability(asset:string){
  const symbol=HISTORICAL_ASSETS.includes(asset as typeof HISTORICAL_ASSETS[number])?asset:"BTC";
  const snapshotSource=usePublicEvidence<HistoricalRawEvent>(
    `/veto_live_decision_history?select=${FIELDS}&symbol=eq.${symbol}&order=observed_at.desc&limit=${HISTORICAL_SNAPSHOT_LIMIT}`,
    90_000,
  );
  const transitionSource=usePublicEvidence<HistoricalRawEvent>(
    `/veto_live_decision_history?select=${FIELDS}&symbol=eq.${symbol}&event_kind=eq.DECISION_CHANGED&order=observed_at.desc&limit=${HISTORICAL_TRANSITION_LIMIT}`,
    90_000,
  );
  const snapshots=useMemo(
    ()=>studyHistoricalSnapshots(snapshotSource.rows,symbol),[snapshotSource.rows,symbol]
  );
  const transitions=useMemo(
    ()=>studyHistoricalTransitions(transitionSource.rows,symbol),[transitionSource.rows,symbol]
  );
  return {
    symbol, snapshots, transitions,
    // LIVE means the public REST transport succeeded, NOT that the returned
    // observations are price-fresh or independently decision-quality validated.
    snapshotTransport:snapshotSource.transport,
    transitionTransport:transitionSource.transport,
    errors:[snapshotSource.error,transitionSource.error].filter(Boolean),
  };
}
