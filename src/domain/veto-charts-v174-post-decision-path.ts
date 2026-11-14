/**
 * VETO Charts V174 — independent, UNVERIFIED local post-decision price-path study.
 *
 * This is NOT a backtest, exchange attestation, paper fill, trade-return,
 * alpha certification or prospective server Decision Memory. It evaluates
 * subsequent CLOSED 4h market marks against an independently checked V170
 * research receipt. It never looks at an unclosed or already-known outcome.
 *
 * Input candles remain client-supplied and untrusted until a future server
 * source collector independently obtains and timestamps them.
 */
import {
  verifyV170ResearchReceipt,
  type V170ResearchReceipt,
} from "./veto-charts-v170-research-evidence.ts";
import type {V168Candle,V168Strategy,V168Status} from
  "./veto-charts-v168-strategy-research.ts";

export const V174_STUDY_KIND="VETO_CHARTS_LOCAL_PRICE_PATH_STUDY_V174" as const;
export const V174_STUDY_VERSION="V174_CLOSED_MARKS_1" as const;
export type V174Mark={
  subsequentClosedBars:1|6|24;
  closedAtMs:number;
  close:number;
  // Close-to-close price movement, NOT a simulated trade or net PnL.
  movePct:number;
};
export type V174PathStatus="WITHHELD"|"PARTIAL"|"COMPLETE";
export type V174PathReason=
  |"INVALID_DECISION_RECEIPT"|"INVALID_MARKET_IDENTITY"|"INVALID_CAPTURE_CLOCK"
  |"MISSING_OR_INVALID_FUTURE_BARS"|"OUTCOME_KNOWN_AT_DECISION_TIME"
  |"FUTURE_BARS_NOT_YET_CLOSED"|"PARTIAL_OBSERVATIONS"|"FULL_OBSERVATIONS";

export type V174FutureFourHourObservations={
  symbol:"BTC"|"ETH";
  instrumentId:string;
  fetchedAtMs:number;
  // The observed source is never promoted to an attested venue feed here.
  bars:readonly V168Candle[];
};

export type V174PostDecisionStudy={
  kind:typeof V174_STUDY_KIND;
  version:typeof V174_STUDY_VERSION;
  status:V174PathStatus;
  reason:V174PathReason;
  decisionId:string|null;
  instrumentId:string|null;
  protocol:V168Strategy|null;
  originalDecisionStatus:V168Status|null;
  decisionAsOfMs:number|null;
  referenceFourHourClosedAtMs:number|null;
  referenceClose:number|null;
  sourceTrust:"UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION";
  observationKind:"CLOSED_4H_PRICE_MARK_ONLY";
  nextBarsProvided:number;
  marks:readonly V174Mark[];
  storedInOwnerLedger:false;
  sourceSignedByExchange:false;
  paperRunId:null;
  executedTradeId:null;
  realizedPnlUsd:null;
  netTradingReturnPct:null;
  authorizesPaperOrder:false;
  authorizesLiveOrder:false;
  independentEdgeValidated:false;
};

const H4=14_400_000;
const finite=(x:unknown):x is number=>typeof x==="number"&&
  Number.isFinite(x);
const safeMs=(x:unknown):x is number=>finite(x)&&Number.isSafeInteger(x)&&x>0;
const roundPct=(v:number)=>Math.round(v*1_000_000)/1_000_000;

const make=(reason:V174PathReason,params?:{
  receipt?:V170ResearchReceipt;
  count?:number;
  marks?:V174Mark[];
  status?:V174PathStatus;
}):V174PostDecisionStudy=>({
  kind:V174_STUDY_KIND,version:V174_STUDY_VERSION,
  status:params?.status??"WITHHELD",reason,
  decisionId:params?.receipt?.decisionId??null,
  instrumentId:params?.receipt?.input.instrumentId??null,
  protocol:params?.receipt?.evaluation.protocol??null,
  originalDecisionStatus:params?.receipt?.evaluation.status??null,
  decisionAsOfMs:params?.receipt?.input.asOf??null,
  referenceFourHourClosedAtMs:
    params?.receipt?.evaluation.fourHourClosedAt??null,
  referenceClose:params?.receipt?.evaluation.observationClose??null,
  sourceTrust:"UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION",
  observationKind:"CLOSED_4H_PRICE_MARK_ONLY",
  nextBarsProvided:params?.count??0,marks:params?.marks??[],
  storedInOwnerLedger:false,sourceSignedByExchange:false,
  paperRunId:null,executedTradeId:null,realizedPnlUsd:null,
  netTradingReturnPct:null,authorizesPaperOrder:false,
  authorizesLiveOrder:false,independentEdgeValidated:false,
});

/**
 * Every supplied mark must be the next **contiguous** 4h close. We do not
 * backfill a skipped candle, sample a partial candle or use intrabar highs
 * that may have occurred before the decision's actual observation time.
 *
 * `nowMs` is local review time, not an authenticated exchange clock.
 */
export async function evaluateV174PostDecisionPath(
  rawReceipt:unknown,
  continuation:V174FutureFourHourObservations|null,
  nowMs:number,
):Promise<V174PostDecisionStudy>{
  try{
    if(!await verifyV170ResearchReceipt(rawReceipt))
      return make("INVALID_DECISION_RECEIPT");
    const receipt=rawReceipt as V170ResearchReceipt;
    if(!continuation || continuation.symbol!==receipt.input.symbol ||
       continuation.instrumentId!==receipt.input.instrumentId)
      return make("INVALID_MARKET_IDENTITY",{receipt});
    if(!safeMs(nowMs)||!safeMs(continuation.fetchedAtMs)||
       continuation.fetchedAtMs>nowMs+1000 ||
       continuation.fetchedAtMs<=receipt.input.asOf)
      return make("INVALID_CAPTURE_CLOCK",{receipt});
    const barAt=receipt.evaluation.fourHourClosedAt;
    const referenceClose=receipt.evaluation.observationClose;
    if(!safeMs(barAt)||!finite(referenceClose)||referenceClose<=0 ||
       !Array.isArray(continuation.bars) ||
       continuation.bars.length===0||continuation.bars.length>24)
      return make("MISSING_OR_INVALID_FUTURE_BARS",{receipt});
    const clean:V168Candle[]=[];
    for(let i=0;i<continuation.bars.length;i++){
      if(!(i in continuation.bars))
        return make("MISSING_OR_INVALID_FUTURE_BARS",{receipt});
      const bar=continuation.bars[i];
      if(!bar || typeof bar!=="object" ||
        ![bar.openTime,bar.open,bar.high,bar.low,bar.close,bar.volume].every(finite) ||
        !Number.isSafeInteger(bar.openTime)||bar.openTime%H4!==0 ||
        bar.openTime!==barAt+i*H4 ||
        bar.open<=0||bar.close<=0||bar.low<=0||
        bar.high<Math.max(bar.open,bar.close,bar.low)||
        bar.low>Math.min(bar.open,bar.close)||
        bar.volume<0)
        return make("MISSING_OR_INVALID_FUTURE_BARS",{receipt});
      const closedAt=bar.openTime+H4;
      if(closedAt<=receipt.input.asOf)
        return make("OUTCOME_KNOWN_AT_DECISION_TIME",{receipt});
      if(closedAt>continuation.fetchedAtMs||closedAt>nowMs)
        return make("FUTURE_BARS_NOT_YET_CLOSED",{receipt});
      clean.push(bar);
    }
    const mark=(count:1|6|24):V174Mark|null=>{
      if(clean.length<count)return null;
      const bar=clean[count-1]!;
      return {
        subsequentClosedBars:count,
        closedAtMs:bar.openTime+H4,close:bar.close,
        movePct:roundPct((bar.close/referenceClose-1)*100),
      };
    };
    const marks=([1,6,24] as const).map(mark)
      .filter((x):x is V174Mark=>x!==null);
    // Mathematical overflow from extreme but finite prices is not a
    // meaningful price outcome. Reject, do not emit Infinity or NaN.
    if(marks.some(x=>!finite(x.movePct)))
      return make("MISSING_OR_INVALID_FUTURE_BARS",{receipt});
    return make(clean.length>=24?"FULL_OBSERVATIONS":"PARTIAL_OBSERVATIONS",{
      receipt,count:clean.length,marks,
      status:clean.length>=24?"COMPLETE":"PARTIAL",
    });
  }catch{return make("INVALID_DECISION_RECEIPT");}
}
