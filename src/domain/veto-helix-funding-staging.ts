/**
 * HELIX / pure staging for observed, already-settled PUBLIC funding rates.
 *
 * This module is NOT a journal writer or account settlement. Public Binance
 * rates + a simulated position produce a MODELED Paper cashflow proposal.
 * All proposals must still be committed by a separate, owner-scoped
 * transaction with exchange history reconciliation, unique (run,time),
 * source hash, rate precision, operator controls, and an audit chain.
 * Until that exists, the QA worker explicitly refuses all NEW Paper entries.
 */
import type {HelixPaperRun} from "./veto-helix-paper-simulator.ts";
import {applyHelixPaperFunding} from "./veto-helix-paper-simulator.ts";
import {reconcilePaperFunding,safeFundingSequence} from "./veto-helix-paper-input.ts";
import type {HelixFundingHistoryResult,HelixSettledFundingObservation}
  from "./veto-helix-funding-feed.ts";

export type HelixFundingProposal={
  kind:"MODELED_PAPER_FUNDING";
  eventId:string;
  runId:string;
  decisionId:string;
  fundingTime:number;
  sourceObservedAt:number;
  fundingRate:number;
  markPrice:number;
  positionQuantity:number;
  cashflowUsd:number;
  balanceAfterUsd:number;
  fundingAccruedAfterUsd:number;
  source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY";
  actualExchangeAccountCashflow:false;
  transactionCommitted:false;
};
export type HelixFundingStaging={
  accepted:boolean;
  reason:string;
  runId:string|null;
  next:HelixPaperRun|null;
  proposals:readonly HelixFundingProposal[];
  cashflowUsd:number|null;
  sourceIndependentlyAttested:false;
  databaseCommitted:false;
  fundingTimelineCompletelyVerified:false;
};
const invalid=(reason:string,runId:string|null=null):HelixFundingStaging=>({
  accepted:false,reason,runId,next:null,proposals:[],cashflowUsd:null,
  sourceIndependentlyAttested:false,databaseCommitted:false,
  fundingTimelineCompletelyVerified:false,
});
const validFunding=(e:HelixSettledFundingObservation,run:HelixPaperRun,
  observedAt:number,previous:number):boolean=>
    !!e&&e.source==="BINANCE_USDM_PUBLIC_FUNDING_HISTORY"&&
    e.symbol===run.symbol&&e.rateType==="Regular"&&
    e.actualAccountCashflow===false&&e.sourceIndependentlyAttested===false&&
    Number.isSafeInteger(e.fundingTime)&&e.fundingTime>previous&&
    e.fundingTime<=observedAt-60_000&&
    e.eventId==="helix_funding_"+run.symbol+"_"+e.fundingTime&&
    Number.isFinite(e.markPrice)&&e.markPrice>0&&
    Number.isFinite(e.fundingRate)&&Math.abs(e.fundingRate)<=0.01&&
    Number.isSafeInteger(e.sourceObservedAt)&&
    e.sourceObservedAt===observedAt;
export function stageHelixPaperFunding(
  run:HelixPaperRun,
  history:HelixFundingHistoryResult,
):HelixFundingStaging{
  const runId=run?.runId??null;
  if(!run||!history||history.symbol!==run.symbol||
    history.source!=="BINANCE_USDM_PUBLIC_FUNDING_HISTORY"||
    history.pageExhaustedWithoutTruncation!==true||
    history.settlementScheduleVerified!==false||
    history.actualAccountCashflow!==false||
    !Number.isSafeInteger(history.observedAt)||history.observedAt<=0||
    !Array.isArray(history.settled)||history.settled.length>99||
    !safeFundingSequence(run.sequence,history.settled.length)||
    !Number.isSafeInteger(run.lastFundingAt)||run.lastFundingAt<0)
    return invalid("UNTRUSTED_FUNDING_SOURCE_OR_RUN",runId);
  if(!run.open){
    if(history.settled.length>0)return invalid("FUNDING_WITHOUT_OPEN_PAPER_POSITION",runId);
    return {accepted:true,reason:"NO_PAPER_POSITION",runId:run.runId,
      next:run,proposals:[],cashflowUsd:0,
      sourceIndependentlyAttested:false,databaseCommitted:false,
      fundingTimelineCompletelyVerified:false};
  }
  let staged=run,previous=Math.max(run.open.openedAt,run.lastFundingAt);
  const proposals:HelixFundingProposal[]=[];
  for(const entry of history.settled){
    if(!validFunding(entry,run,history.observedAt,previous))
      return invalid("FUNDING_RECORD_IDENTITY_OR_ORDER_INVALID",runId);
    const outcome=applyHelixPaperFunding(staged,{
      eventId:entry.eventId,settledAt:entry.fundingTime,
      observedAt:entry.sourceObservedAt,markPrice:entry.markPrice,
      fundingRate:entry.fundingRate,
    });
    if(outcome.state!=="RECORDED"||!outcome.next.open||
      outcome.action!=="MARK"||
      !Number.isFinite(outcome.next.balanceUsd))
      return invalid("FUNDING_MODEL_REFUSED_SETTLEMENT",runId);
    const cashflow=outcome.next.balanceUsd-staged.balanceUsd;
    const expected=-(staged.open!.side==="LONG"?1:-1)*
      entry.markPrice*staged.open!.quantity*entry.fundingRate;
    if(!reconcilePaperFunding(staged.balanceUsd,outcome.next.balanceUsd,
      staged.open!.fundingUsd,outcome.next.open.fundingUsd,expected))
      return invalid("FUNDING_CASHFLOW_RECONCILIATION_FAILED",runId);
    const next:HelixPaperRun={...outcome.next,sequence:staged.sequence+1};
    proposals.push({
      kind:"MODELED_PAPER_FUNDING",
      eventId:entry.eventId,runId:run.runId,
      decisionId:staged.open!.decisionId,fundingTime:entry.fundingTime,
      sourceObservedAt:entry.sourceObservedAt,
      fundingRate:entry.fundingRate,markPrice:entry.markPrice,
      positionQuantity:staged.open!.quantity,cashflowUsd:cashflow,
      balanceAfterUsd:next.balanceUsd,
      fundingAccruedAfterUsd:next.open!.fundingUsd,
      source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
      actualExchangeAccountCashflow:false,transactionCommitted:false,
    });
    staged=next;previous=entry.fundingTime;
  }
  return {accepted:true,
    reason:proposals.length?"AWAITING_ATOMIC_PAPER_COMMIT":"NO_FINALIZED_FUNDING_IN_SOURCE_PAGE",
    runId:run.runId,next:staged,proposals,
    cashflowUsd:staged.balanceUsd-run.balanceUsd,
    sourceIndependentlyAttested:false,databaseCommitted:false,
    fundingTimelineCompletelyVerified:false};
}
