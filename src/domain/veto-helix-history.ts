/**
 * VETO HELIX / V1 HISTORY REPLAY
 * Research receipts only: accepts an already-authorized caller's ordered data.
 * No data fetch, persistence, credential handling, exchange action or trusted
 * server/source attestation is provided. Never attribute older Paper runs.
 */
export type HelixJournalBase = {
  runId:string;eventId:string;ordinal:number;at:number;
};
export type HelixDecisionEvent=HelixJournalBase & {
  kind:"DECISION";decisionId:string;side:"LONG"|"SHORT"|"WAIT";
  sourceObservedAt:number;protocolVersion:"HELIX_RESEARCH_V1";
};
export type HelixOpenEvent=HelixJournalBase & {
  kind:"OPEN";decisionId:string;side:"LONG"|"SHORT";
  price:number;qty:number;feeUsd:number;
};
export type HelixCloseEvent=HelixJournalBase & {
  kind:"CLOSE";price:number;qty:number;feeUsd:number;
};
export type HelixFundingEvent=HelixJournalBase & {
  kind:"FUNDING";signedCashflowUsd:number;
};
export type HelixMarkEvent=HelixJournalBase & {
  kind:"MARK";price:number;sourceObservedAt:number;
};
export type HelixPaperEvent=
 |HelixDecisionEvent|HelixOpenEvent|HelixCloseEvent|HelixFundingEvent|HelixMarkEvent;
export type HelixClosedReceipt={
  decisionId:string;side:"LONG"|"SHORT";openedAt:number;closedAt:number;
  entry:number;exit:number;qty:number;grossPnlUsd:number;
  feesUsd:number;fundingCashflowUsd:number;netPnlUsd:number;
};
export type HelixPaperLedgerReadout={
  accepted:boolean;reason:string;
  runId:string|null;
  count:number;
  closed:HelixClosedReceipt[];
  realizedNetUsd:number|null;
  openPosition:{
    decisionId:string;side:"LONG"|"SHORT";qty:number;entry:number;
    mark:number|null;unrealizedGrossUsd:number|null;
  }|null;
  sourceIndependentlyAttested:false;
  orderExecutedOnExchange:false;
  liveTradingEligible:false;
};
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const id=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const validPositive=(x:unknown):x is number=>finite(x)&&x>0;
function reject(reason:string,runId:string|null=null):HelixPaperLedgerReadout{
  return {accepted:false,reason,runId,count:0,closed:[],realizedNetUsd:null,
    openPosition:null,sourceIndependentlyAttested:false,
    orderExecutedOnExchange:false,liveTradingEligible:false};
}
export function replayHelixPaperEvidence(
  events:readonly HelixPaperEvent[],
  expectedRunId:string,
  initialEquityUsd:number,
  asOf:number,
):HelixPaperLedgerReadout{
  if(!Array.isArray(events)||events.length>10000||!id(expectedRunId)||
     !validPositive(initialEquityUsd)||!finite(asOf)||asOf<=0)
    return reject("INVALID_REPLAY_INPUT");
  const seen=new Set<string>(),decisions=new Map<string,HelixDecisionEvent>();
  const usedDecisions=new Set<string>();
  const closed:HelixClosedReceipt[]=[];
  let open:null|{decisionId:string;side:"LONG"|"SHORT";at:number;entry:number;qty:number;fee:number;funding:number;mark:number|null}=null;
  let realizedNet=0,previousAt=0;
  for(let i=0;i<events.length;i++){
    const e=events[i]!;
    if(!e||e.runId!==expectedRunId||!id(e.eventId)||seen.has(e.eventId)||
      !Number.isSafeInteger(e.ordinal)||e.ordinal!==i+1||
      !finite(e.at)||e.at<=0||e.at>asOf||e.at<previousAt)
      return reject("EVENT_IDENTITY_OR_CLOCK_INVALID",expectedRunId);
    seen.add(e.eventId);previousAt=e.at;
    if(e.kind==="DECISION"){
      if(!id(e.decisionId)||decisions.has(e.decisionId)||
        !["LONG","SHORT","WAIT"].includes(e.side)||
        e.protocolVersion!=="HELIX_RESEARCH_V1"||
        !finite(e.sourceObservedAt)||e.sourceObservedAt>e.at||
        e.at-e.sourceObservedAt>120_000)
        return reject("DECISION_SOURCE_INVALID",expectedRunId);
      decisions.set(e.decisionId,e);
    }else if(e.kind==="OPEN"){
      const d=decisions.get(e.decisionId);
      if(open||!d||usedDecisions.has(e.decisionId)||d.side==="WAIT"||
        d.side!==e.side||e.at-d.at>300_000||!validPositive(e.price)||
        !validPositive(e.qty)||!finite(e.feeUsd)||e.feeUsd<0||
        e.price*e.qty>initialEquityUsd*.25)
        return reject("OPEN_NOT_AUTHORIZED_BY_RECORDED_CANDIDATE",expectedRunId);
      open={decisionId:e.decisionId,side:e.side,at:e.at,entry:e.price,
        qty:e.qty,fee:e.feeUsd,funding:0,mark:null};
      usedDecisions.add(e.decisionId);
    }else if(e.kind==="FUNDING"){
      if(!open||!finite(e.signedCashflowUsd)||
        Math.abs(e.signedCashflowUsd)>open.entry*open.qty*.05)
        return reject("FUNDING_WITHOUT_VERIFIABLE_POSITION",expectedRunId);
      open.funding+=e.signedCashflowUsd;
    }else if(e.kind==="MARK"){
      if(!open||!validPositive(e.price)||!finite(e.sourceObservedAt)||
        e.sourceObservedAt>e.at||e.at-e.sourceObservedAt>120_000)
        return reject("MARK_INVALID_OR_NOT_SOURCE_BOUND",expectedRunId);
      open.mark=e.price;
    }else if(e.kind==="CLOSE"){
      if(!open||!validPositive(e.price)||!validPositive(e.qty)||
        Math.abs(e.qty-open.qty)>Math.max(1e-10,open.qty*1e-9)||
        !finite(e.feeUsd)||e.feeUsd<0)
        return reject("CLOSE_NOT_RECONCILED",expectedRunId);
      const direction=open.side==="LONG"?1:-1;
      const gross=(e.price-open.entry)*open.qty*direction;
      const net=gross-open.fee-e.feeUsd+open.funding;
      if(!finite(net))return reject("NON_FINITE_SETTLEMENT",expectedRunId);
      realizedNet+=net;
      closed.push({decisionId:open.decisionId,side:open.side,openedAt:open.at,
        closedAt:e.at,entry:open.entry,exit:e.price,qty:open.qty,
        grossPnlUsd:gross,feesUsd:open.fee+e.feeUsd,
        fundingCashflowUsd:open.funding,netPnlUsd:net});
      open=null;
    }else return reject("UNKNOWN_EVENT_KIND",expectedRunId);
  }
  if(!finite(realizedNet))return reject("INVALID_EQUITY_RECONCILIATION",expectedRunId);
  return {accepted:true,reason:"DESCRIPTIVE_RESEARCH_ONLY",runId:expectedRunId,
    count:events.length,closed,realizedNetUsd:realizedNet,
    openPosition:open?{decisionId:open.decisionId,side:open.side,
      qty:open.qty,entry:open.entry,mark:open.mark,
      unrealizedGrossUsd:open.mark===null?null:
        (open.mark-open.entry)*open.qty*(open.side==="LONG"?1:-1)}:null,
    sourceIndependentlyAttested:false,
    orderExecutedOnExchange:false,liveTradingEligible:false};
}
