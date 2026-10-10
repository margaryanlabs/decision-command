import assert from "node:assert/strict";
import test from "node:test";
import {parseForwardPublicSnapshot,forwardSampleFreshness,FORWARD_PUBLIC_MODELS} from "../src/domain/education/forward-paper-public.ts";
import {forwardQuality} from "../src/domain/education/forward-paper-evidence.ts";
import {analyzeForwardExperiment} from "../src/domain/education/forward-research-intelligence.ts";
const approx=(actual,expected,epsilon=1e-9)=>assert.ok(Math.abs(actual-expected)<epsilon,`Expected ${actual} ≈ ${expected}`);

const BASE="2026-10-10T10:00:00.000Z";
const FIRST="2026-10-10T10:01:00.000Z";
const SECOND="2026-10-10T10:02:00.000Z";
function fixture(){
  return {
    schemaVersion:1,researchAuthority:"NOT_VALIDATED",tradingEnabled:false,
    dataAuthenticity:"UNVERIFIED_CANONICAL_FEATURE",
    protocol:"veto-research-forward-v1",runKey:"VETO_BTC_FORWARD_V1",
    status:"ACTIVE",symbol:"BTC",sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED",
    startingEquityUsd:1000,feeBps:10,slippageBps:5,maxDrawdownLimitPct:25,
    observationCount:2,precommittedAt:BASE,lastMarketTs:SECOND,lastReceivedAt:SECOND,
    recentMarks:[
      {time:FIRST,receivedAt:"2026-10-10T10:01:03.000Z",priceUsd:100,sourceAgeSeconds:3,gapSeconds:null},
      {time:SECOND,receivedAt:"2026-10-10T10:01:59.000Z",priceUsd:101,sourceAgeSeconds:-1,gapSeconds:60},
    ],
    recentFills:[{
      strategy:"buy-hold",side:"BUY",signalTime:FIRST,time:SECOND,
      referencePriceUsd:101,virtualPriceUsd:101.0505,
      quantity:9.8,feeUsd:1,notionalUsd:999,
    }],
    models:FORWARD_PUBLIC_MODELS.map(strategy=>({
      strategy,cashUsd:1000,quantity:0,costBasisUsd:0,feesUsd:0,realizedPnlUsd:0,
      halted:false,equityCurve:[
        {time:FIRST,equityUsd:1000,drawdownPct:0,exposureUsd:0},
        {time:SECOND,equityUsd:1000,drawdownPct:0,exposureUsd:0},
      ],
    })),
  };
}
test("accepts only clearly unverified opt-in forward paper published model snapshots",()=>{
  const f=parseForwardPublicSnapshot(fixture());
  assert.equal(f.models.length,5);
  assert.equal(f.tradingEnabled,false);
  assert.equal(f.models[0].equityCurve.length,2);
  assert.equal(f.evidence.recentMarks.length,2);
  assert.equal(f.evidence.recentFills.length,1);
});
test("hard rejects fake authority, live trade permission and unauthentic data",()=>{
  for(const patch of [
    {researchAuthority:"VALIDATED"},{tradingEnabled:true},{dataAuthenticity:"EXCHANGE_SIGNED"},
    {schemaVersion:2},{protocol:"SOME_PRODUCTION_BOT"},
    {sourceClass:"EXCHANGE_AUTHENTICATED"},{lastMarketTs:BASE},
  ])assert.throws(()=>parseForwardPublicSnapshot({...fixture(),...patch}));
});
test("requires one of every independently synchronized strategy, not duplicate/poisoned curves",()=>{
  let x=fixture();
  x.models[1].strategy=x.models[0].strategy;
  assert.throws(()=>parseForwardPublicSnapshot(x),/MODEL|SAMPLE/);
  x=fixture();
  x.models[2].equityCurve[1].time=FIRST;
  assert.throws(()=>parseForwardPublicSnapshot(x),/NON_MONOTONIC/);
  x=fixture();
  x.models[2].equityCurve[1].time="2026-10-10T10:02:05Z";
  assert.throws(()=>parseForwardPublicSnapshot(x),/NON_MONOTONIC/);
  x=fixture();
  x.models[3].equityCurve[0].equityUsd=-1;
  assert.throws(()=>parseForwardPublicSnapshot(x),/OBSERVATION/);
});
test("freshness is honest: old or future projections are never labelled live",()=>{
  const start=Date.parse(SECOND);
  assert.equal(forwardSampleFreshness(SECOND,start+60_000).fresh,true);
  assert.equal(forwardSampleFreshness(SECOND,start+200_000).fresh,false);
  assert.equal(forwardSampleFreshness(SECOND,start-10_000).fresh,false);
  assert.equal(forwardSampleFreshness("invalid",start).fresh,false);
});

test("source quality is descriptive and detects negative source clocks",()=>{
  const f=parseForwardPublicSnapshot(fixture());
  const q=forwardQuality(f.evidence,f.observationCount);
  assert.equal(q.fullObservationCount,2);
  assert.equal(q.windowObservations,2);
  assert.equal(q.latestPriceUsd,101);
  assert.equal(q.medianSourceAgeSeconds,1);
  assert.equal(q.clockSkewCount,1);
  assert.equal(q.gapCount,0);
  assert.equal(q.virtualFillCountInWindow,1);
  assert.equal(q.smallSample,true);
  assert.equal(q.observedMinuteCoveragePct,100);
});
test("rejects any forged, regressed or future-dated recorded source mark",()=>{
  let d=fixture();
  d.recentMarks[1].priceUsd=0;
  assert.throws(()=>parseForwardPublicSnapshot(d),/MARK/);
  d=fixture();d.recentMarks[1].time=FIRST;
  assert.throws(()=>parseForwardPublicSnapshot(d),/MONOTONIC/);
  d=fixture();d.recentMarks[1].gapSeconds=100;
  assert.throws(()=>parseForwardPublicSnapshot(d),/GAP/);
  d=fixture();d.recentMarks[0].gapSeconds=70;
  assert.throws(()=>parseForwardPublicSnapshot(d),/FIRST_MARK_GAP/);
  d=fixture();d.recentMarks[1].sourceAgeSeconds=-7;
  assert.throws(()=>parseForwardPublicSnapshot(d),/MARK/);
});
test("refuses fabricated fills, mismatched model timeline or orders before signal",()=>{
  let d=fixture();d.recentFills[0].signalTime=SECOND;
  assert.throws(()=>parseForwardPublicSnapshot(d),/IMPOSSIBLE/);
  d=fixture();d.recentFills[0].side="EXECUTED";
  assert.throws(()=>parseForwardPublicSnapshot(d),/FILL/);
  d=fixture();d.recentFills[0].feeUsd=-1;
  assert.throws(()=>parseForwardPublicSnapshot(d),/FILL/);
  d=fixture();d.models[0].equityCurve.pop();
  assert.throws(()=>parseForwardPublicSnapshot(d),/SAMPLE|DESYNC/);
  d=fixture();d.recentMarks=[];
  assert.throws(()=>parseForwardPublicSnapshot(d),/EVIDENCE/);
});
test("public evidence window never implies a full sample or independently certified fills",()=>{
  const f=fixture();
  f.observationCount=1000;
  f.recentMarks[0].priceUsd=100;
  const q=forwardQuality(parseForwardPublicSnapshot(f).evidence,f.observationCount);
  assert.equal(q.windowObservations,2);
  assert.equal(q.fullObservationCount,1000);
  assert.equal(q.smallSample,false);
  f.recentFills[0].time="2026-10-10T10:03:00Z";
  assert.throws(()=>parseForwardPublicSnapshot(f),/IMPOSSIBLE/);
});

test("scientific review refuses validated-alpha labels despite coherent positive accounts",()=>{
  const s=parseForwardPublicSnapshot(fixture());
  const r=analyzeForwardExperiment(s,Date.parse(SECOND)+1000);
  assert.equal(r.researchAuthority,"NOT_VALIDATED");
  assert.equal(r.allowedToClaimEdge,false);
  assert.equal(r.scientificStatus,"COLLECTING");
  assert.equal(r.sampleCoverage,"FULL_RUN");
  assert.equal(r.activeCandidates,3);
  assert.equal(r.series.length,2);
  assert.ok(r.models.every(m=>m.ledgerReconciles));
  assert.ok(r.reasons.includes("NOT_ENOUGH_EVENTS"));
  assert.ok(r.reasons.includes("NOT_ENOUGH_TIME"));
  assert.ok(r.reasons.includes("NON_EXECUTABLE_MARKS"));
  assert.ok(r.reasons.includes("NO_INDEPENDENT_REPLICATION"));
  assert.equal(r.models.find(m=>m.strategy==="buy-hold").passiveDifferencePp,0);
});
test("all candidate comparisons use costed passive portfolio, NOT gross source marks",()=>{
  const d=fixture();
  const passive=d.models.find(m=>m.strategy==="buy-hold");
  passive.cashUsd=1050;passive.equityCurve[1].equityUsd=1050;
  const sma=d.models.find(m=>m.strategy==="sma");
  sma.cashUsd=1060;sma.equityCurve[1].equityUsd=1060;
  const r=analyzeForwardExperiment(parseForwardPublicSnapshot(d),Date.parse(SECOND)+2000);
  approx(r.sourceReferenceReturnPct,1);
  approx(r.models.find(m=>m.strategy==="sma").windowReturnPct,6);
  approx(r.models.find(m=>m.strategy==="sma").passiveDifferencePp,1);
  approx(r.models.find(m=>m.strategy==="cash").passiveDifferencePp,-5);
  assert.equal(r.models.find(m=>m.strategy==="buy-hold").passiveDifferencePp,0);
  approx(r.series.at(-1)["sma-excess"],1);
  assert.equal(r.allowedToClaimEdge,false);
});
test("trailing-window metrics NEVER mislabel cumulative lifetime return as window edge",()=>{
  const d=fixture();
  d.observationCount=500;
  const sma=d.models.find(m=>m.strategy==="sma");
  sma.equityCurve[0].equityUsd=2000;
  sma.equityCurve[1].equityUsd=2100;
  sma.cashUsd=2100;
  const r=analyzeForwardExperiment(parseForwardPublicSnapshot(d),Date.parse(SECOND));
  assert.equal(r.sampleCoverage,"TRAILING_120_ONLY");
  assert.ok(r.reasons.includes("PARTIAL_WINDOW"));
  approx(r.models.find(m=>m.strategy==="sma").windowReturnPct,5);
  approx(r.models.find(m=>m.strategy==="sma").passiveDifferencePp,5);
  assert.equal(r.allowedToClaimEdge,false);
});
test("accounting mismatch is an explicit DATA_QUALITY_HOLD, never ignored for an apparent winner",()=>{
  const d=fixture();
  d.models[0].equityCurve[1].equityUsd=1000000;
  const r=analyzeForwardExperiment(parseForwardPublicSnapshot(d),Date.parse(SECOND));
  assert.ok(r.reasons.includes("ACCOUNTING_MISMATCH"));
  assert.equal(r.scientificStatus,"DATA_QUALITY_HOLD");
  assert.equal(r.models.find(m=>m.strategy==="sma").ledgerReconciles,false);
});
test("source stale, negative age and nominal capture gates cannot be mistaken for model edge",()=>{
  const s=parseForwardPublicSnapshot(fixture());
  const old=analyzeForwardExperiment(s,Date.parse(SECOND)+300000);
  assert.equal(old.scientificStatus,"DATA_QUALITY_HOLD");
  assert.ok(old.reasons.includes("STALE_SOURCE"));
  assert.ok(old.reasons.includes("SOURCE_CLOCK_SKEW"));
  assert.equal(old.allowedToClaimEdge,false);
  const halted=fixture();halted.status="HALTED";
  assert.equal(analyzeForwardExperiment(parseForwardPublicSnapshot(halted),Date.parse(SECOND)).scientificStatus,"RISK_HALTED");
});
test("notional scaling preserves window-return percentages and cost ratios",()=>{
  const d=fixture();const a=analyzeForwardExperiment(parseForwardPublicSnapshot(d),Date.parse(SECOND));
  const bigger=fixture();
  bigger.startingEquityUsd=2000;
  for(const m of bigger.models){
    m.cashUsd*=2;m.equityCurve.forEach(p=>{p.equityUsd*=2;p.exposureUsd*=2;});
    m.feesUsd*=2;m.quantity*=2;m.costBasisUsd*=2;
  }
  const b=analyzeForwardExperiment(parseForwardPublicSnapshot(bigger),Date.parse(SECOND));
  for(let i=0;i<5;i++){
    assert.equal(a.models[i].windowReturnPct,b.models[i].windowReturnPct);
    assert.equal(a.models[i].passiveDifferencePp,b.models[i].passiveDifferencePp);
    assert.equal(a.models[i].lifetimeFeeCostPctOfInitial,b.models[i].lifetimeFeeCostPctOfInitial);
  }
});
