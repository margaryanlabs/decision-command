/**
 * VETO Charts V176 — pure application-append-only Decision Memory contract.
 *
 * This module NEVER trusts imported client prices as source evidence.
 * Callers MUST verify V175 HMAC+owner on the server and obtain view from
 * independent native Hyperliquid server fetch before DB writes.
 * 
 * A V176 decision includes WAIT/NO_TRADE as originally recorded; even
 * COMPLETE price marks never become net trading PnL or a Paper run.
 */
import type {
 V175ServerAnchor,V175FollowupReadout,V175ObservedMark,
} from "./veto-charts-v175-server-price-path.ts";

export const V176_MEMORY_KIND="VETO_CHARTS_SERVER_DECISION_MEMORY_V176" as const;
export const V176_MEMORY_VERSION="V176_APPEND_ONLY_RESEARCH_1" as const;
export type V176MemoryState=
 "DISABLED"|"NOT_REGISTERED"|"RECORDED"|"ALREADY_RECORDED"|
 "CONFLICT"|"UNAVAILABLE"|"INVALID_SOURCE";
export type V176MemoryAck={
 kind:typeof V176_MEMORY_KIND;
 version:typeof V176_MEMORY_VERSION;
 status:V176MemoryState;
 anchorId:string|null;
 newMarks:number;
 persistedDecision:boolean;
 // This ack never grants Paper/Live execution or PnL attribution.
 paperRunId:null;
 realizedPnlUsd:null;
 authorizesOrder:false;
};
export const makeV176Ack=(
 status:V176MemoryState,anchorId:string|null=null,
 newMarks=0,persistedDecision=false,
):V176MemoryAck=>({
 kind:V176_MEMORY_KIND,version:V176_MEMORY_VERSION,
 status,anchorId,newMarks,persistedDecision,
 paperRunId:null,realizedPnlUsd:null,authorizesOrder:false,
});

export type V176DecisionInsert={
 owner_user_id:string;
 anchor_id:string;
 instrument_id:"HYPERLIQUID:PERP:BTC"|"HYPERLIQUID:PERP:ETH";
 decision_as_of_ms:number;
 reference_closed_at_ms:number;
 reference_close:number;
 issuer_at_ms:number;
 expires_at_ms:number;
 adaptive_trend_status:"NO_TRADE"|"RESEARCH_CANDIDATE";
 adaptive_trend_reason:string;
 confirmed_breakout_status:"NO_TRADE"|"RESEARCH_CANDIDATE";
 confirmed_breakout_reason:string;
 signed_anchor:V175ServerAnchor;
 source_provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED";
};
export type V176MarkInsert={
 owner_user_id:string;
 anchor_id:string;
 subsequent_closed_bars:1|6|24;
 source_closed_at_ms:number;
 source_close:number;
 price_move_pct:number;
 source_fetched_at_ms:number;
 source_provenance:"CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED";
 collection_mode:"USER_REQUESTED_NOT_CONTINUOUS"|"SCHEDULED_SERVER_SWEEP";
 // Scheduled mark must carry its current Postgres job-claim token;
 // manually requested observations have no cron lease.
 lease_token:string|null;
 mark_sha256:string;
};

/**
 * Pure preflight for one atomic INSERT of missing 1/6/24 market marks.
 * Detect all conflicts BEFORE any database write. Never upsert, overwrite
 * or mix an existing contradictory close into a seemingly valid cohort.
 */
export type V176MarkFingerprint={
 subsequent_closed_bars:1|6|24;
 mark_sha256:string;
};
export type V176AppendPlan={
 state:"CONFLICT"|"ALREADY_RECORDED"|"INSERT_MISSING";
 missingHorizons:readonly (1|6|24)[];
};
export function planV176MarkAppend(
 wanted:readonly V176MarkFingerprint[],
 existing:readonly V176MarkFingerprint[],
):V176AppendPlan{
 const conflict:V176AppendPlan={state:"CONFLICT",missingHorizons:[]};
 if(!Array.isArray(wanted)||wanted.length<1||wanted.length>3||
    !Array.isArray(existing)||existing.length>wanted.length)
  return conflict;
 const good=(x:V176MarkFingerprint)=>!!x&&
   (x.subsequent_closed_bars===1||
    x.subsequent_closed_bars===6||
    x.subsequent_closed_bars===24)&&
   typeof x.mark_sha256==="string"&&/^[a-f0-9]{64}$/.test(x.mark_sha256);
 const byHorizon=new Map<number,string>();
 let last=0;
 for(const mark of wanted){
  if(!good(mark)||mark.subsequent_closed_bars<=last)return conflict;
  byHorizon.set(mark.subsequent_closed_bars,mark.mark_sha256);
  last=mark.subsequent_closed_bars;
 }
 const matched=new Set<number>();
 for(const stored of existing){
  if(!good(stored)||matched.has(stored.subsequent_closed_bars)||
     byHorizon.get(stored.subsequent_closed_bars)!==stored.mark_sha256)
   return conflict;
  matched.add(stored.subsequent_closed_bars);
 }
 const missingHorizons=wanted.map(x=>x.subsequent_closed_bars)
  .filter(x=>!matched.has(x));
 return {state:missingHorizons.length?"INSERT_MISSING":"ALREADY_RECORDED",
  missingHorizons};
}

const H4=14_400_000;
const isUUID=(s:unknown):s is string=>typeof s==="string"&&
 /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const safe=(n:unknown):n is number=>typeof n==="number"&&
 Number.isSafeInteger(n)&&n>0;
const finitePositive=(n:unknown):n is number=>typeof n==="number"&&
 Number.isFinite(n)&&n>0;
const exactMarket=(s:unknown)=>s==="HYPERLIQUID:PERP:BTC"||
 s==="HYPERLIQUID:PERP:ETH";
const status=(s:unknown)=>s==="NO_TRADE"||s==="RESEARCH_CANDIDATE";
const reason=(s:unknown)=>typeof s==="string"&&
 /^[A-Z_]{3,80}$/.test(s);
const h=(s:unknown)=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);

/** This is shape validation, NOT cryptographic proof verification.
 * The server caller must verifyV175OwnerProspectiveAnchor first. */
export function projectV176DecisionInsert(
 ownerId:string,anchor:V175ServerAnchor,
):V176DecisionInsert|null{
 if(!isUUID(ownerId)||!anchor||
    anchor.kind!=="VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175"||
    anchor.version!=="V175_ANCHOR_1"||
    !/^v175-[0-9a-f]{64}$/.test(anchor.anchorId)||
    !exactMarket(anchor.instrumentId)||
    !safe(anchor.decisionAsOfMs)||
    !safe(anchor.referenceClosedAtMs)||
    anchor.referenceClosedAtMs%H4!==0||
    anchor.referenceClosedAtMs>anchor.decisionAsOfMs||
    !finitePositive(anchor.referenceClose)||
    !safe(anchor.issuedAtMs)||!safe(anchor.expiresAtMs)||
    anchor.issuedAtMs<anchor.decisionAsOfMs||
    anchor.expiresAtMs-anchor.issuedAtMs!==14*86_400_000||
    !status(anchor.adaptiveTrendStatus)||
    !status(anchor.confirmedBreakoutStatus)||
    !reason(anchor.adaptiveTrendReason)||
    !reason(anchor.confirmedBreakoutReason)||
    !h(anchor.sourceSha256)||!h(anchor.protocolsSha256)||
    anchor.provenance!=="CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED"||
    anchor.storedInOwnerLedger!==false||
    anchor.hasPaperLink!==false||anchor.paperRunId!==null||
    anchor.realizedPnlUsd!==null||
    anchor.authorizesLiveOrder!==false||
    anchor.authorizesPaperOrder!==false)return null;
 return {
  owner_user_id:ownerId,anchor_id:anchor.anchorId,
  instrument_id:anchor.instrumentId,
  decision_as_of_ms:anchor.decisionAsOfMs,
  reference_closed_at_ms:anchor.referenceClosedAtMs,
  reference_close:anchor.referenceClose,
  issuer_at_ms:anchor.issuedAtMs,expires_at_ms:anchor.expiresAtMs,
  adaptive_trend_status:anchor.adaptiveTrendStatus,
  adaptive_trend_reason:anchor.adaptiveTrendReason,
  confirmed_breakout_status:anchor.confirmedBreakoutStatus,
  confirmed_breakout_reason:anchor.confirmedBreakoutReason,
  signed_anchor:anchor,
  source_provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
 };
}

export type V176ValidatedMark={
 mark:V175ObservedMark;
 source_fetched_at_ms:number;
};
/** The origin must be server-fetched V175; no partial/foreign/future mark
 * or unexplained PnL field can pass the immutable DB conversion. */
export function projectV176ClosedMarks(
 anchor:V175ServerAnchor,view:V175FollowupReadout,
):readonly V176ValidatedMark[]|null{
 if(!anchor||!view||view.kind!=="VETO_CHARTS_SERVER_PRICE_PATH_V175"||
    view.anchorId!==anchor.anchorId||
    view.instrumentId!==anchor.instrumentId||
    view.referenceClosedAtMs!==anchor.referenceClosedAtMs||
    view.referenceClose!==anchor.referenceClose||
    !safe(view.observedAtMs)||view.observedAtMs<anchor.issuedAtMs||
    !Number.isSafeInteger(view.barsObserved)||
    view.barsObserved<0||view.barsObserved>24||
    view.sourceTrust!=="CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED"||
    (view.collectionMode!=="USER_REQUESTED_NOT_CONTINUOUS"&&
     view.collectionMode!=="SCHEDULED_SERVER_SWEEP")||
    !["AWAITING","PARTIAL","COMPLETE"].includes(view.status)||
    view.storedInOwnerLedger!==false||view.hasPaperLink!==false||
    view.realizedPnlUsd!==null||view.netTradingReturnPct!==null||
    view.authorizesPaperOrder!==false||view.authorizesLiveOrder!==false||
    !Array.isArray(view.marks)||view.marks.length>3)return null;
 const out:V176ValidatedMark[]=[];
 let last=0;
 for(const mark of view.marks){
  if(!mark||!([1,6,24] as readonly number[]).includes(mark.subsequentClosedBars)||
     mark.subsequentClosedBars<=last||
     view.barsObserved<mark.subsequentClosedBars||
     !safe(mark.closedAtMs)||
     mark.closedAtMs!==anchor.referenceClosedAtMs+
       mark.subsequentClosedBars*H4||
     mark.closedAtMs<=anchor.issuedAtMs||
     mark.closedAtMs>view.observedAtMs||
     !finitePositive(mark.close)||
     typeof mark.priceMovePct!=="number"||
     !Number.isFinite(mark.priceMovePct)||
     mark.priceMovePct!==
       Math.round((mark.close/anchor.referenceClose-1)*100*1_000_000)/1_000_000)
   return null;
  out.push({mark,source_fetched_at_ms:view.observedAtMs});
  last=mark.subsequentClosedBars;
 }
 if((view.status==="AWAITING"&&(view.barsObserved!==0||out.length!==0))||
    (view.status==="PARTIAL"&&(view.barsObserved<1||
      view.barsObserved>=24))||
    (view.status==="COMPLETE"&&view.barsObserved!==24))
  return null;
 const horizons=[1,6,24];
 const required=horizons.filter(n=>n<=view.barsObserved);
 if(out.length!==required.length||
    out.some((item,i)=>item.mark.subsequentClosedBars!==required[i]))
  return null;
 return out;
}
