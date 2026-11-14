import test from "node:test";
import assert from "node:assert/strict";
import {createV170ResearchReceipt} from "../src/domain/veto-charts-v170-research-evidence.ts";
import {
 evaluateV174PostDecisionPath,V174_STUDY_KIND,
} from "../src/domain/veto-charts-v174-post-decision-path.ts";

const DAY=86_400_000,H4=14_400_000,START=Date.UTC(2025,0,1);
const bar=(openTime,close,volume=100)=>({
 openTime,open:close-.4,high:close+1.4,low:close-1.4,
 close,volume,
});
function history(last=258){
 const daily=Array.from({length:230},(_,i)=>bar(START+i*DAY,100+i*.7,800+i));
 const fourHour=Array.from({length:90},(_,i)=>bar(START+215*DAY+i*H4,240+i*.1,120));
 fourHour[89]=bar(fourHour[89].openTime,last,260);
 const asOf=START+230*DAY;
 return {
  symbol:"BTC",instrumentId:"HYPERLIQUID:PERP:BTC",
  asOf,daily,fourHour,source:{
   instrumentId:"HYPERLIQUID:PERP:BTC",
   observedAt:asOf,verifiedClosedBars:true,
   dailyFetchedAt:asOf,fourHourFetchedAt:asOf,
  },
 };
}
function future(count=24){
 const at=START+230*DAY;
 return {
  symbol:"BTC",instrumentId:"HYPERLIQUID:PERP:BTC",
  fetchedAtMs:at+count*H4+1000,
  bars:Array.from({length:count},(_,i)=>bar(at+i*H4,260+i,160+i)),
 };
}
const note=async()=>createV170ResearchReceipt(history(),"CONFIRMED_BREAKOUT");

test("24 sequential post-decision marks yield an observational complete study",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(24);
 const study=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs+100);
 assert.equal(study.kind,V174_STUDY_KIND);
 assert.equal(study.status,"COMPLETE");
 assert.equal(study.reason,"FULL_OBSERVATIONS");
 assert.equal(study.decisionId,receipt.decisionId);
 assert.equal(study.originalDecisionStatus,receipt.evaluation.status);
 assert.deepEqual(study.marks.map(x=>x.subsequentClosedBars),[1,6,24]);
 assert.equal(study.marks[0].closedAtMs,obs.bars[0].openTime+H4);
 assert.equal(study.marks[1].closedAtMs,obs.bars[5].openTime+H4);
 assert.equal(study.marks[2].closedAtMs,obs.bars[23].openTime+H4);
 assert.equal(study.marks[0].movePct,
  Math.round((obs.bars[0].close/receipt.evaluation.observationClose-1)*1e8)/1e6);
});

test("partial observations never invent 24h or 96h marks",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(2);
 const study=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(study.status,"PARTIAL");
 assert.equal(study.reason,"PARTIAL_OBSERVATIONS");
 assert.deepEqual(study.marks.map(x=>x.subsequentClosedBars),[1]);
 assert.equal(study.nextBarsProvided,2);
});

test("NO_TRADE decisions are independently observable and never fake a paper trade",async()=>{
 const receipt=await createV170ResearchReceipt(history(248),"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 assert.equal(receipt.evaluation.status,"NO_TRADE");
 const obs=future(6);
 const study=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(study.status,"PARTIAL");
 assert.equal(study.originalDecisionStatus,"NO_TRADE");
 assert.deepEqual(study.marks.map(x=>x.subsequentClosedBars),[1,6]);
 assert.equal(study.realizedPnlUsd,null);
 assert.equal(study.netTradingReturnPct,null);
 assert.equal(study.executedTradeId,null);
 assert.equal(study.paperRunId,null);
 assert.equal(study.authorizesLiveOrder,false);
 assert.equal(study.independentEdgeValidated,false);
});

test("altered V170 source receipt is not allowed to claim observed outcomes",async()=>{
 const receipt=await note();assert.ok(receipt);
 const invalid=JSON.parse(JSON.stringify(receipt));
 invalid.input.fourHour[20].close+=3;
 const obs=future();
 const report=await evaluateV174PostDecisionPath(invalid,obs,obs.fetchedAtMs);
 assert.equal(report.status,"WITHHELD");
 assert.equal(report.reason,"INVALID_DECISION_RECEIPT");
 assert.equal(report.marks.length,0);
 assert.equal(report.decisionId,null);
});

test("exact venue and symbol identity is required, Binance cannot borrow Hyperliquid marks",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future();
 obs.instrumentId="BINANCE:SPOT:BTCUSDT";
 assert.equal((await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs)).reason,
  "INVALID_MARKET_IDENTITY");
 obs.instrumentId="HYPERLIQUID:PERP:BTC";obs.symbol="ETH";
 assert.equal((await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs)).reason,
  "INVALID_MARKET_IDENTITY");
});

test("gaps, duplicates and a skipped first bar invalidate the entire mark sequence",async()=>{
 const receipt=await note();assert.ok(receipt);
 for(const index of [0,3]){
  const obs=future(7);obs.bars[index].openTime+=H4;
  assert.equal((await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs)).reason,
    "MISSING_OR_INVALID_FUTURE_BARS");
 }
});

test("an unclosed future candle cannot enter any observational outcome",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(6);
 obs.fetchedAtMs=obs.bars[5].openTime+H4-1;
 const report=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(report.status,"WITHHELD");
 assert.equal(report.reason,"FUTURE_BARS_NOT_YET_CLOSED");
 assert.equal(report.marks.length,0);
});

test("a candle already closed at decision time cannot count as a future result",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(1);
 // A later decision asOf can only examine marks actually closing afterward.
 const altered=JSON.parse(JSON.stringify(receipt));
 altered.input.asOf+=H4;
 altered.evaluation.asOf+=H4;
 const report=await evaluateV174PostDecisionPath(altered,obs,obs.fetchedAtMs);
 assert.equal(report.status,"WITHHELD");
 assert.equal(report.reason,"INVALID_DECISION_RECEIPT");
});

test("capture time must be later than the full bar close and precede review time",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(6);
 obs.fetchedAtMs+=20000;
 assert.equal((await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs-3000)).reason,
  "INVALID_CAPTURE_CLOCK");
 const old=future(6);
 old.fetchedAtMs=receipt.input.asOf;
 assert.equal((await evaluateV174PostDecisionPath(receipt,old,old.fetchedAtMs+300)).reason,
  "INVALID_CAPTURE_CLOCK");
});

test("malformed sparse array and non-finite price never score a price move",async()=>{
 const receipt=await note();assert.ok(receipt);
 const sparse=future(8);delete sparse.bars[4];
 assert.equal((await evaluateV174PostDecisionPath(receipt,sparse,sparse.fetchedAtMs)).reason,
  "MISSING_OR_INVALID_FUTURE_BARS");
 const nan=future(8);nan.bars[3].close=Infinity;
 assert.equal((await evaluateV174PostDecisionPath(receipt,nan,nan.fetchedAtMs)).reason,
  "MISSING_OR_INVALID_FUTURE_BARS");
});

test("too many bars and missing observations are withheld, not silently truncated",async()=>{
 const receipt=await note();assert.ok(receipt);
 const over=future(25);
 assert.equal((await evaluateV174PostDecisionPath(receipt,over,over.fetchedAtMs)).reason,
  "MISSING_OR_INVALID_FUTURE_BARS");
 assert.equal((await evaluateV174PostDecisionPath(receipt,null,receipt.input.asOf+1000)).reason,
  "INVALID_MARKET_IDENTITY");
});

test("uncertified input always emits an explicit unverified research-only provenance",async()=>{
 const receipt=await note();assert.ok(receipt);
 const obs=future(24);
 const report=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(report.sourceTrust,"UNVERIFIED_CLIENT_SUPPLIED_CONTINUATION");
 assert.equal(report.observationKind,"CLOSED_4H_PRICE_MARK_ONLY");
 assert.equal(report.storedInOwnerLedger,false);
 assert.equal(report.sourceSignedByExchange,false);
 assert.equal(report.authorizesPaperOrder,false);
 assert.equal(report.authorizesLiveOrder,false);
 assert.equal(report.netTradingReturnPct,null);
 assert.equal(report.realizedPnlUsd,null);
});

test("a genuinely late decision must not count a bar already closed at observation",async()=>{
 const input=history();
 input.asOf+=H4;
 input.source.observedAt=input.asOf;
 input.source.dailyFetchedAt=input.asOf;
 input.source.fourHourFetchedAt=input.asOf;
 const receipt=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const obs=future(1);
 const study=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(study.status,"WITHHELD");
 assert.equal(study.reason,"OUTCOME_KNOWN_AT_DECISION_TIME");
 assert.equal(study.marks.length,0);
});

test("extreme but finite prices cannot produce an infinite percentage",async()=>{
 const input=history(1e-300);
 input.fourHour=input.fourHour.map(x=>({
  ...x,open:1e-300,high:2e-300,low:1e-301,close:1e-300,
 }));
 const receipt=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 const obs=future(1);
 obs.bars[0]={...obs.bars[0],open:1e300,high:1e300,low:1e300,close:1e300};
 const study=await evaluateV174PostDecisionPath(receipt,obs,obs.fetchedAtMs);
 assert.equal(study.status,"WITHHELD");
 assert.equal(study.reason,"MISSING_OR_INVALID_FUTURE_BARS");
});
