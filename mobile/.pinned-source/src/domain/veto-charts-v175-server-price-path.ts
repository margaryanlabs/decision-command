/**
 * VETO Charts V175 — server-origin prospective price-path contract.
 *
 * A server-signed anchor records an observed reference before later bars
 * exist. An owner can save it and request a separate, server-fetched future
 * price review. This is NOT an append-only server ledger, a trade, realized
 * PnL, an exchange signature, proof of profitability or complete sample.
 */
export const V175_ANCHOR_KIND="VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175" as const;
export const V175_ANCHOR_VERSION="V175_ANCHOR_1" as const;
export const V175_FOLLOWUP_KIND="VETO_CHARTS_SERVER_PRICE_PATH_V175" as const;
export const V175_FOUR_HOURS=14_400_000;
export const V175_ANCHOR_LIFETIME_MS=14*86_400_000;
export type V175Instrument="HYPERLIQUID:PERP:BTC"|"HYPERLIQUID:PERP:ETH";
export type V175ResearchStatus="NO_TRADE"|"RESEARCH_CANDIDATE";
export type V175ServerAnchor={
  kind:typeof V175_ANCHOR_KIND;
  version:typeof V175_ANCHOR_VERSION;
  keyId:"V175_QA_1";
  anchorId:string;
  issuedAtMs:number;
  expiresAtMs:number;
  ownerTag:string;
  instrumentId:V175Instrument;
  decisionAsOfMs:number;
  referenceClosedAtMs:number;
  referenceClose:number;
  dailyFetchedAtMs:number;
  fourHourFetchedAtMs:number;
  sourceSha256:string;
  protocolsSha256:string;
  adaptiveTrendStatus:V175ResearchStatus;
  adaptiveTrendReason:string;
  confirmedBreakoutStatus:V175ResearchStatus;
  confirmedBreakoutReason:string;
  provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED";
  storedInOwnerLedger:false;
  hasPaperLink:false;
  paperRunId:null;
  realizedPnlUsd:null;
  authorizesPaperOrder:false;
  authorizesLiveOrder:false;
  signature:string;
};
export type V175ClosedBar={
  openTime:number;
  closeTime:number;
  open:number;
  high:number;
  low:number;
  close:number;
  volume:number;
};
export type V175ObservedMark={
  subsequentClosedBars:1|6|24;
  closedAtMs:number;
  close:number;
  priceMovePct:number;
};
export type V175FollowupStatus="WITHHELD"|"AWAITING"|"PARTIAL"|"COMPLETE";
export type V175FollowupReason=
  "INVALID_SOURCE"|"OUTSIDE_AVAILABLE_HISTORY"|"INVALID_CAPTURE_CLOCK"|
  "INVALID_CANDLE_SEQUENCE"|"AWAITING_CLOSED_BAR"|
  "PARTIAL_CLOSED_OBSERVATIONS"|"COMPLETE_CLOSED_OBSERVATIONS";
export type V175FollowupReadout={
  kind:typeof V175_FOLLOWUP_KIND;
  status:V175FollowupStatus;
  reason:V175FollowupReason;
  anchorId:string;
  instrumentId:V175Instrument;
  referenceClosedAtMs:number;
  referenceClose:number;
  observedAtMs:number;
  barsObserved:number;
  marks:readonly V175ObservedMark[];
  sourceTrust:"CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED";
  collectionMode:"USER_REQUESTED_NOT_CONTINUOUS"|"SCHEDULED_SERVER_SWEEP";
  storedInOwnerLedger:false;
  hasPaperLink:false;
  realizedPnlUsd:null;
  netTradingReturnPct:null;
  authorizesPaperOrder:false;
  authorizesLiveOrder:false;
};
const isNum=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const ms=(n:unknown):n is number=>isNum(n)&&Number.isSafeInteger(n)&&n>0;
const isInstrument=(id:unknown):id is V175Instrument=>
  id==="HYPERLIQUID:PERP:BTC"||id==="HYPERLIQUID:PERP:ETH";
const round=(v:number)=>Math.round(v*1_000_000)/1_000_000;

/**
 * Call ONLY after verifyV175OwnerAnchor succeeds on the Charts SSR server.
 * This pure function validates source timing/continuity but cannot verify
 * HMACs itself. Input must be the existing fetchCandles native 4h result.
 */
export function evaluateV175ServerPricePath(
 anchor:V175ServerAnchor,
 rows:readonly V175ClosedBar[],
 capturedAtMs:number,
 collectionMode:V175FollowupReadout["collectionMode"]="USER_REQUESTED_NOT_CONTINUOUS",
):V175FollowupReadout{
 const make=(status:V175FollowupStatus,reason:V175FollowupReason,
  barsObserved=0,marks:readonly V175ObservedMark[]=[]):V175FollowupReadout=>({
    kind:V175_FOLLOWUP_KIND,status,reason,
    anchorId:anchor.anchorId,instrumentId:anchor.instrumentId,
    referenceClosedAtMs:anchor.referenceClosedAtMs,
    referenceClose:anchor.referenceClose,
    observedAtMs:capturedAtMs,barsObserved,marks,
    sourceTrust:"CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED",
    collectionMode,
    storedInOwnerLedger:false,hasPaperLink:false,
    realizedPnlUsd:null,netTradingReturnPct:null,
    authorizesPaperOrder:false,authorizesLiveOrder:false,
  });
 if(!isInstrument(anchor.instrumentId)||!ms(anchor.referenceClosedAtMs)||
    anchor.referenceClosedAtMs%V175_FOUR_HOURS!==0||
    !isNum(anchor.referenceClose)||anchor.referenceClose<=0)
   return make("WITHHELD","INVALID_SOURCE");
 if(!ms(capturedAtMs)||capturedAtMs<anchor.issuedAtMs||
    capturedAtMs<anchor.referenceClosedAtMs)
   return make("WITHHELD","INVALID_CAPTURE_CLOCK");
 if(!Array.isArray(rows)||rows.length>202)
   return make("WITHHELD","INVALID_SOURCE");
 for(let i=0;i<rows.length;i++){
   if(!(i in rows)||!rows[i]||!ms(rows[i]!.openTime)||
     !ms(rows[i]!.closeTime)||rows[i]!.openTime%V175_FOUR_HOURS!==0||
     rows[i]!.closeTime!==rows[i]!.openTime+V175_FOUR_HOURS-1||
     ![rows[i]!.open,rows[i]!.high,rows[i]!.low,
       rows[i]!.close,rows[i]!.volume].every(isNum)||
     rows[i]!.open<=0||rows[i]!.high<=0||rows[i]!.low<=0||
     rows[i]!.close<=0||rows[i]!.volume<0||
     rows[i]!.high<Math.max(rows[i]!.open,rows[i]!.close,rows[i]!.low)||
     rows[i]!.low>Math.min(rows[i]!.open,rows[i]!.close)||
     (i>0&&rows[i]!.openTime<=rows[i-1]!.openTime))
     return make("WITHHELD","INVALID_CANDLE_SEQUENCE");
 }
 if(rows.length===0)return make("WITHHELD","OUTSIDE_AVAILABLE_HISTORY");
 const start=rows.findIndex(row=>row.openTime===anchor.referenceClosedAtMs);
 // Never infer the next 4h close from an adjacent but missing source row.
 if(start<0)return make("WITHHELD","OUTSIDE_AVAILABLE_HISTORY");
 const seen:V175ClosedBar[]=[];
 for(let i=start;i<rows.length&&seen.length<24;i++){
   const candle=rows[i]!;
   if(candle.openTime!==anchor.referenceClosedAtMs+seen.length*V175_FOUR_HOURS)
     return make("WITHHELD","INVALID_CANDLE_SEQUENCE");
   const closedAtMs=candle.openTime+V175_FOUR_HOURS;
   if(closedAtMs>capturedAtMs)break; // currently forming candle is NOT evidence
   // A bar closed at/before the original server issue cannot be an outcome.
   if(closedAtMs<=anchor.issuedAtMs)
     return make("WITHHELD","INVALID_CAPTURE_CLOCK");
   seen.push(candle);
 }
 if(seen.length===0)return make("AWAITING","AWAITING_CLOSED_BAR");
 const marks:V175ObservedMark[]=[];
 for(const n of [1,6,24] as const){
   if(seen.length<n)continue;
   const candle=seen[n-1]!;
   const move=round((candle.close/anchor.referenceClose-1)*100);
   if(!isNum(move))return make("WITHHELD","INVALID_SOURCE");
   marks.push({
     subsequentClosedBars:n,closedAtMs:candle.openTime+V175_FOUR_HOURS,
     close:candle.close,priceMovePct:move,
   });
 }
 return make(seen.length>=24?"COMPLETE":"PARTIAL",
   seen.length>=24?"COMPLETE_CLOSED_OBSERVATIONS":"PARTIAL_CLOSED_OBSERVATIONS",
   seen.length,marks);
}
