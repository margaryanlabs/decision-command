import test from "node:test";
import assert from "node:assert/strict";
import {V168_RESEARCH_RULES} from "../src/domain/veto-charts-v168-strategy-research.ts";
import {
  V170_STRATEGY_REGISTRY,V170_REGISTRY_VERSION,
  v170StrategyRecord,createV170ResearchReceipt,verifyV170ResearchReceipt,
} from "../src/domain/veto-charts-v170-research-evidence.ts";

const DAY=86_400_000,H4=14_400_000,START=Date.UTC(2025,0,1);
const bar=(openTime,close,volume=100)=>({
  openTime,open:close-.4,high:close+1.3,low:close-1.3,close,volume,
});
function fixture(){
 const daily=Array.from({length:230},(_,i)=>bar(START+i*DAY,100+i*.7,800+i));
 const fourHour=Array.from({length:90},(_,i)=>bar(START+215*DAY+i*H4,240+i*.10,120));
 fourHour[89]=bar(fourHour[89].openTime,258,260);
 const asOf=START+230*DAY;
 return {symbol:"BTC",instrumentId:"BINANCE:SPOT:BTCUSDT",
   source:{instrumentId:"BINANCE:SPOT:BTCUSDT",
     observedAt:asOf,verifiedClosedBars:true},
   asOf,daily,fourHour};
}

test("registry freezes two research-only protocols with exact runtime rules",()=>{
 assert.equal(V170_STRATEGY_REGISTRY.length,2);
 assert.equal(new Set(V170_STRATEGY_REGISTRY.map(x=>x.id)).size,2);
 assert.equal(V170_STRATEGY_REGISTRY.every(x=>x.stage==="RESEARCH_ONLY"),true);
 assert.equal(V170_STRATEGY_REGISTRY.every(x=>x.liveEligible===false),true);
 assert.equal(V170_STRATEGY_REGISTRY.every(x=>x.hasProspectiveServerRecord===false),true);
 assert.equal(V170_STRATEGY_REGISTRY.every(x=>x.parameters===V168_RESEARCH_RULES),true);
 assert.equal(Object.isFrozen(V168_RESEARCH_RULES),true);
 assert.equal(v170StrategyRecord("ADAPTIVE_TREND")?.implementation,"V168_RESEARCH_1");
 assert.equal(v170StrategyRecord("UNKNOWN"),null);
});

test("a source-bound research candidate has reproducible SHA-256 identity",async()=>{
 const input=fixture();
 const a=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 const b=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(a);assert.ok(b);
 assert.deepEqual(a,b);
 assert.equal(a.registryVersion,V170_REGISTRY_VERSION);
 assert.match(a.sha256,/^[0-9a-f]{64}$/);
 assert.match(a.sourceSha256,/^[0-9a-f]{64}$/);
 assert.match(a.rulesSha256,/^[0-9a-f]{64}$/);
 assert.equal(a.decisionId,"v170-local-"+a.sha256);
 assert.equal(a.evaluation.status,"RESEARCH_CANDIDATE");
 assert.equal(await verifyV170ResearchReceipt(a),true);
 assert.equal(await verifyV170ResearchReceipt(JSON.parse(JSON.stringify(a))),true);
});

test("NO_TRADE is logged with identical integrity care as candidates",async()=>{
 const input=fixture();
 input.fourHour[89]=bar(input.fourHour[89].openTime,248,120);
 const receipt=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 assert.equal(receipt.evaluation.status,"NO_TRADE");
 assert.equal(receipt.evaluation.reason,"NO_CONFIRMED_BREAKOUT");
 assert.equal(receipt.evaluation.evidenceId,null);
 assert.equal(await verifyV170ResearchReceipt(receipt),true);
});

test("protocol identities differ on the same exact closed candle history",async()=>{
 const input=fixture();
 const trend=await createV170ResearchReceipt(input,"ADAPTIVE_TREND");
 const breakout=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(trend && breakout);
 assert.notEqual(trend.decisionId,breakout.decisionId);
 assert.notEqual(trend.rulesSha256,breakout.rulesSha256);
 assert.equal(trend.sourceSha256,breakout.sourceSha256);
});

test("a changed volume-only candle changes Decision ID without inventing fills",async()=>{
 const input=fixture();
 const a=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 input.daily[70]={...input.daily[70],volume:input.daily[70].volume+1};
 const b=await createV170ResearchReceipt(input,"CONFIRMED_BREAKOUT");
 assert.ok(a&&b);
 assert.notEqual(a.decisionId,b.decisionId);
 assert.equal(a.realizedPnlUsd,null);
 assert.equal(b.outcomeId,null);
 assert.equal(b.paperRunId,null);
 assert.equal(b.authorizesLiveOrder,false);
 assert.equal(b.authorizesPaperOrder,false);
});

test("tampered downloaded packets fail integrity verification",async()=>{
 const original=await createV170ResearchReceipt(fixture(),"CONFIRMED_BREAKOUT");
 assert.ok(original);
 const tampered=JSON.parse(JSON.stringify(original));
 tampered.input.daily[4].volume+=10;
 assert.equal(await verifyV170ResearchReceipt(tampered),false);
 const changedStatus=JSON.parse(JSON.stringify(original));
 changedStatus.evaluation.status="VALIDATED";
 assert.equal(await verifyV170ResearchReceipt(changedStatus),false);
 const fakeRun=JSON.parse(JSON.stringify(original));
 fakeRun.paperRunId="invented";
 assert.equal(await verifyV170ResearchReceipt(fakeRun),false);
 const fakeOutcome=JSON.parse(JSON.stringify(original));
 fakeOutcome.realizedPnlUsd=100000;
 assert.equal(await verifyV170ResearchReceipt(fakeOutcome),false);
});

test("unknown strategies, foreign sources, unclosed and gapped bars produce no receipt",async()=>{
 const raw=fixture();
 assert.equal(await createV170ResearchReceipt(raw,"FAKE"),null);
 const foreign=fixture();
 foreign.source.instrumentId="BINANCE:SPOT:ETHUSDT";
 assert.equal(await createV170ResearchReceipt(foreign,"ADAPTIVE_TREND"),null);
 const future=fixture();
 future.daily[229].openTime=future.asOf;
 assert.equal(await createV170ResearchReceipt(future,"CONFIRMED_BREAKOUT"),null);
 const gap=fixture();
 gap.fourHour[50].openTime+=H4;
 assert.equal(await createV170ResearchReceipt(gap,"CONFIRMED_BREAKOUT"),null);
});

test("malformed input never crashes verification or mints a fake decision",async()=>{
 assert.equal(await createV170ResearchReceipt(null,"ADAPTIVE_TREND"),null);
 const bad=fixture();
 bad.daily[12]=null;
 assert.equal(await createV170ResearchReceipt(bad,"ADAPTIVE_TREND"),null);
 assert.equal(await verifyV170ResearchReceipt(null),false);
 assert.equal(await verifyV170ResearchReceipt({kind:"something-else"}),false);
 const cyclic={};
 cyclic.self=cyclic;
 assert.equal(await verifyV170ResearchReceipt(cyclic),false);
});

test("local evidence explicitly disclaims ownership, attestation and performance",async()=>{
 const receipt=await createV170ResearchReceipt(fixture(),"ADAPTIVE_TREND");
 assert.ok(receipt);
 assert.equal(receipt.localSnapshotOnly,true);
 assert.equal(receipt.sourceBound,true);
 assert.equal(receipt.persistedToOwnerLedger,false);
 assert.equal(receipt.prospectiveServerRegistration,false);
 assert.equal(receipt.independentExchangeAttestation,false);
 assert.equal(receipt.independentlyValidated,false);
 assert.equal(receipt.executionId,null);
 assert.equal(receipt.paperRunId,null);
 assert.equal(receipt.outcomeId,null);
 assert.equal(receipt.realizedPnlUsd,null);
});

test("per-timeframe source arrival clocks are hashed and must predate analysis",async()=>{
 const first=fixture();
 first.asOf+=2000;
 first.source.dailyFetchedAt=first.asOf-1000;
 first.source.fourHourFetchedAt=first.asOf-500;
 first.source.observedAt=first.source.fourHourFetchedAt;
 const receipt=await createV170ResearchReceipt(first,"CONFIRMED_BREAKOUT");
 assert.ok(receipt);
 assert.equal(receipt.input.source.dailyFetchedAt,first.source.dailyFetchedAt);
 assert.equal(receipt.input.source.fourHourFetchedAt,first.source.fourHourFetchedAt);
 assert.equal(await verifyV170ResearchReceipt(receipt),true);
 const changed=JSON.parse(JSON.stringify(receipt));
 changed.input.source.dailyFetchedAt-=100;
 assert.equal(await verifyV170ResearchReceipt(changed),false);
 const beforeClose=fixture();
 beforeClose.source.dailyFetchedAt=beforeClose.asOf-1000;
 beforeClose.source.fourHourFetchedAt=beforeClose.asOf;
 assert.equal(await createV170ResearchReceipt(beforeClose,"CONFIRMED_BREAKOUT"),null);
});

test("unserializable costs and holes never receive an audit identity",async()=>{
 const x=fixture();
 x.costs={equityUsd:100_000,riskPct:0.5,feeBpsPerSide:NaN,
   slippageBpsPerSide:5};
 assert.equal(await createV170ResearchReceipt(x,"CONFIRMED_BREAKOUT"),null);
 const y=fixture();
 delete y.daily[20];
 assert.equal(await createV170ResearchReceipt(y,"CONFIRMED_BREAKOUT"),null);
});
