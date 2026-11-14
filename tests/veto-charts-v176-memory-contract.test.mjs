import test from "node:test";
import assert from "node:assert/strict";
import {
 makeV176Ack,projectV176DecisionInsert,projectV176ClosedMarks,
 planV176MarkAppend,
 V176_MEMORY_KIND,
} from "../src/domain/veto-charts-v176-memory-contract.ts";
import {evaluateV175ServerPricePath,V175_FOUR_HOURS} from
 "../src/domain/veto-charts-v175-server-price-path.ts";

const H=V175_FOUR_HOURS;
const T=Date.UTC(2026,10,14,12);
const OWNER="11111111-1111-4111-8111-111111111111";
const OTHER="22222222-2222-4222-8222-222222222222";
const base=()=>({
 kind:"VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175",
 version:"V175_ANCHOR_1",keyId:"V175_QA_1",anchorId:"v175-"+"e".repeat(64),
 issuedAtMs:T+2*60_000,expiresAtMs:T+2*60_000+14*86_400_000,
 ownerTag:"f".repeat(64),instrumentId:"HYPERLIQUID:PERP:BTC",
 decisionAsOfMs:T+60_000,referenceClosedAtMs:T,referenceClose:100,
 dailyFetchedAtMs:T+20_000,fourHourFetchedAtMs:T+30_000,
 sourceSha256:"a".repeat(64),protocolsSha256:"b".repeat(64),
 adaptiveTrendStatus:"NO_TRADE",
 adaptiveTrendReason:"NO_ADAPTIVE_TREND_CONFIRMATION",
 confirmedBreakoutStatus:"RESEARCH_CANDIDATE",
 confirmedBreakoutReason:"RESEARCH_HYPOTHESIS_ONLY",
 provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
 storedInOwnerLedger:false,hasPaperLink:false,paperRunId:null,
 realizedPnlUsd:null,authorizesPaperOrder:false,
 authorizesLiveOrder:false,signature:"c".repeat(64),
});
const bars=(n=24)=>Array.from({length:n},(_,i)=>{
 const openTime=T+i*H,p=101+i;
 return {openTime,closeTime:openTime+H-1,
  open:p-.2,high:p+1,low:p-1,close:p,volume:40+i};
});
const view=(n=24,mode="USER_REQUESTED_NOT_CONTINUOUS")=>
 evaluateV175ServerPricePath(base(),bars(n),T+n*H+300,mode);

test("original owner, exact 4h close and both NO_TRADE/candidate reasons enter record",()=>{
 const d=projectV176DecisionInsert(OWNER,base());
 assert.ok(d);
 assert.equal(d.owner_user_id,OWNER);
 assert.equal(d.instrument_id,"HYPERLIQUID:PERP:BTC");
 assert.equal(d.adaptive_trend_status,"NO_TRADE");
 assert.equal(d.adaptive_trend_reason,"NO_ADAPTIVE_TREND_CONFIRMATION");
 assert.equal(d.confirmed_breakout_status,"RESEARCH_CANDIDATE");
 assert.equal(d.confirmed_breakout_reason,"RESEARCH_HYPOTHESIS_ONLY");
 assert.equal(d.reference_close,100);
 assert.equal(d.signed_anchor.storedInOwnerLedger,false);
});
test("foreign/invalid owner, venue or unauthorized Paper attribution never projects",()=>{
 assert.equal(projectV176DecisionInsert("anonymous",base()),null);
 assert.equal(projectV176DecisionInsert(OWNER,{...base(),
  instrumentId:"BINANCE:SPOT:BTCUSDT"}),null);
 assert.equal(projectV176DecisionInsert(OWNER,{...base(),
  realizedPnlUsd:999}),null);
 assert.equal(projectV176DecisionInsert(OWNER,{...base(),
  authorizesLiveOrder:true}),null);
 assert.equal(projectV176DecisionInsert(OWNER,{...base(),
  paperRunId:OTHER}),null);
});
test("full server-owned follow-up yields EXACT 1/6/24 immutable source marks",()=>{
 const r=view(24);
 assert.equal(r.status,"COMPLETE");
 const marks=projectV176ClosedMarks(base(),r);
 assert.ok(marks);
 assert.deepEqual(marks.map(x=>x.mark.subsequentClosedBars),[1,6,24]);
 assert.deepEqual(marks.map(x=>x.mark.closedAtMs),[T+H,T+6*H,T+24*H]);
 assert.equal(marks[0].mark.priceMovePct,1);
 assert.equal(marks[0].source_fetched_at_ms,r.observedAtMs);
});
test("scheduled forward captures are accepted and not called user-triggered",()=>{
 const r=view(6,"SCHEDULED_SERVER_SWEEP");
 assert.equal(r.collectionMode,"SCHEDULED_SERVER_SWEEP");
 const marks=projectV176ClosedMarks(base(),r);
 assert.ok(marks);
 assert.deepEqual(marks.map(x=>x.mark.subsequentClosedBars),[1,6]);
});
test("closed-bar AWAITING records no PnL or fabricated observation",()=>{
 const r=evaluateV175ServerPricePath(base(),bars(1),T+H-1);
 assert.equal(r.status,"AWAITING");
 const marks=projectV176ClosedMarks(base(),r);
 assert.deepEqual(marks,[]);
});
test("missing horizons never get filled by guessed winning outcomes",()=>{
 const r=view(2);
 assert.equal(r.status,"PARTIAL");
 const marks=projectV176ClosedMarks(base(),r);
 assert.deepEqual(marks.map(x=>x.mark.subsequentClosedBars),[1]);
});
test("cross-decision, fake Paper or source provenance cannot enter future ledger",()=>{
 const r=view(6);
 assert.equal(projectV176ClosedMarks({...base(),anchorId:"v175-"+"d".repeat(64)},r),null);
 assert.equal(projectV176ClosedMarks(base(),{...r,netTradingReturnPct:12}),null);
 assert.equal(projectV176ClosedMarks(base(),{...r,hasPaperLink:true}),null);
 assert.equal(projectV176ClosedMarks(base(),{...r,sourceTrust:"EXCHANGE_ATTESTED"}),null);
});
test("tampered mark price, time, percentage or chronology is not persisted",()=>{
 const r=view(24);
 const edit=(mark)=>({...r,marks:r.marks.map((x,i)=>i===0?{...x,...mark}:x)});
 assert.equal(projectV176ClosedMarks(base(),edit({priceMovePct:2000})),null);
 assert.equal(projectV176ClosedMarks(base(),edit({closedAtMs:T-H})),null);
 assert.equal(projectV176ClosedMarks(base(),edit({close:1000})),null);
 assert.equal(projectV176ClosedMarks(base(),{...r,observedAtMs:T}),null);
});
test("extra/missing/duplicate horizon marks fail the whole payload",()=>{
 const r=view(24);
 assert.equal(projectV176ClosedMarks(base(),{
  ...r,marks:[r.marks[0],r.marks[0],r.marks[2]],
 }),null);
 assert.equal(projectV176ClosedMarks(base(),{
  ...r,marks:[r.marks[0],r.marks[2]],
 }),null);
 assert.equal(projectV176ClosedMarks(base(),{
  ...r,marks:[...r.marks,{...r.marks[2],subsequentClosedBars:24}],
 }),null);
});
test("APPEND-only acknowledged storage never authorizes trade or invents returns",()=>{
 const ack=makeV176Ack("RECORDED",base().anchorId,3,true);
 assert.equal(ack.kind,V176_MEMORY_KIND);
 assert.equal(ack.status,"RECORDED");
 assert.equal(ack.persistedDecision,true);
 assert.equal(ack.newMarks,3);
 assert.equal(ack.paperRunId,null);
 assert.equal(ack.realizedPnlUsd,null);
 assert.equal(ack.authorizesOrder,false);
 const error=makeV176Ack("UNAVAILABLE");
 assert.equal(error.persistedDecision,false);
});

const fingerprints=()=>[
 {subsequent_closed_bars:1,mark_sha256:"a".repeat(64)},
 {subsequent_closed_bars:6,mark_sha256:"b".repeat(64)},
 {subsequent_closed_bars:24,mark_sha256:"c".repeat(64)},
];

test("V176 preflights all horizons before ONE atomic append",()=>{
 const wanted=fingerprints();
 const plan=planV176MarkAppend(wanted,[]);
 assert.equal(plan.state,"INSERT_MISSING");
 assert.deepEqual(plan.missingHorizons,[1,6,24]);
 const already=planV176MarkAppend(wanted,[wanted[0]]);
 assert.equal(already.state,"INSERT_MISSING");
 assert.deepEqual(already.missingHorizons,[6,24]);
 const done=planV176MarkAppend(wanted,wanted);
 assert.equal(done.state,"ALREADY_RECORDED");
 assert.deepEqual(done.missingHorizons,[]);
});

test("late 24-bar conflict forbids writing earlier otherwise-valid observations",()=>{
 const wanted=fingerprints();
 const stored=[{...wanted[2],mark_sha256:"f".repeat(64)}];
 const plan=planV176MarkAppend(wanted,stored);
 assert.equal(plan.state,"CONFLICT");
 assert.deepEqual(plan.missingHorizons,[]);
});

test("duplicates, illegal horizon, bad hash and unordered marks fail closed",()=>{
 const wanted=fingerprints();
 for(const bad of [
  [wanted[0],wanted[0]], // duplicate registered mark
  [{subsequent_closed_bars:3,mark_sha256:"d".repeat(64)}],
  [{subsequent_closed_bars:1,mark_sha256:"not-a-digest"}],
 ]){
  assert.equal(planV176MarkAppend(wanted,bad).state,"CONFLICT");
 }
 assert.equal(planV176MarkAppend([...wanted].reverse(),[]).state,"CONFLICT");
 assert.equal(planV176MarkAppend([{...wanted[0],mark_sha256:"0"}],[]).state,"CONFLICT");
 assert.equal(planV176MarkAppend([],[]).state,"CONFLICT");
});

test("matching on later confirmed marks without earlier history never fabricates trades",()=>{
 const wanted=fingerprints();
 const plan=planV176MarkAppend(wanted,[wanted[2]]);
 assert.equal(plan.state,"INSERT_MISSING");
 assert.deepEqual(plan.missingHorizons,[1,6]);
});
