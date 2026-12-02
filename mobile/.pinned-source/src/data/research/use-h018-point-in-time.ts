import {useMemo} from "react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {
  calculateH018, H018_JOURNAL_CAP,type H018RawEvent,type H018Horizon,
} from "@/domain/research-h018-point-in-time";
import type {VenueResearchSeries} from "@/domain/education/market-history-normalization";

const ASSETS=["BTC","ETH","SOL"] as const;
export type H018Asset=typeof ASSETS[number];
export function useH018Research(symbol:H018Asset,series:VenueResearchSeries|null,horizon:H018Horizon){
  const source=usePublicEvidence<H018RawEvent>(
    `/veto_live_decision_history?select=proof_slug,symbol,observed_at,created_at,decision,event_kind,market_state,summary_code&symbol=eq.${symbol}&event_kind=in.(DECISION_CHANGED,SNAPSHOT_INITIAL)&order=created_at.desc&limit=${H018_JOURNAL_CAP}`,
    120_000,
  );
  const report=useMemo(
    ()=>series&&series.instrument===symbol?calculateH018(source.rows,series,symbol,horizon):null,
    [series,source.rows,symbol,horizon],
  );
  return{report,journalTransport:source.transport,journalError:source.error};
}
