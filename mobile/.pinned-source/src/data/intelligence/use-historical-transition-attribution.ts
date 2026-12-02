import {useMemo} from "react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {ATTRIBUTION_LIMIT,studyHistoricalAttribution,type AttributionRawEvent} from "@/domain/historical-transition-attribution";
import {HISTORICAL_ASSETS} from "@/domain/historical-decision-stability";

export function useHistoricalTransitionAttribution(requestedSymbol:string){
  const symbol=HISTORICAL_ASSETS.includes(requestedSymbol as typeof HISTORICAL_ASSETS[number])?requestedSymbol:"BTC";
  const source=usePublicEvidence<AttributionRawEvent>(
    `/veto_live_decision_history?select=proof_slug,symbol,observed_at,event_kind,decision,previous_decision,summary_code,market_state,safety_verdict,model_version,evidence_coverage&symbol=eq.${symbol}&event_kind=eq.DECISION_CHANGED&order=observed_at.desc&limit=${ATTRIBUTION_LIMIT}`,
    60_000,
  );
  const study=useMemo(()=>studyHistoricalAttribution(source.rows,symbol),[source.rows,symbol]);
  return {study,transport:source.transport,error:source.error};
}
