import test from "node:test";
import assert from "node:assert/strict";
import {parseResearchMonitor,assessResearchMonitor} from "../src/domain/education/research-monitor-020.ts";
const t0="2026-10-10T13:02:00.000Z",t1="2026-10-10T13:03:02.000Z",t2="2026-10-10T13:04:07.000Z";
function fixture(){
 return {
  schemaVersion:1,protocol:"veto-research-monitor-020",
  researchAuthority:"NOT_VALIDATED",dataAuthenticity:"UNVERIFIED_CANONICAL_FEATURE",
  tradingEnabled:false,runKey:"VETO_BTC_FWD_20261010_01",symbol:"BTC",status:"ACTIVE",
  serverTime:"2026-10-10T13:04:10Z",precommittedAt:"2026-10-10T13:01:00Z",
  lastMarketTs:t2,lastReceivedAt:"2026-10-10T13:04:09Z",actualLastMarketTs:t2,
  reportedObservations:3,storedObservations:3,modelCount:5,
  expectedEquityPoints:15,actualEquityPoints:15,modeledFills:1,
  displayedWindowCount:3,samplingGapsOver240Seconds:0,largestSamplingGapSeconds:65,
  negativeSourceClockCount:1,medianSourceClockDeltaSeconds:1,
  incompleteMarkSets:0,mismatchedEquityRowsInWindow:0,latestAccountMismatchCount:0,
  recentWindow:[
   {marketTs:t0,sourceClockDeltaSeconds:2,gapSeconds:null,accountPoints:5,accountMismatches:0},
   {marketTs:t1,sourceClockDeltaSeconds:-1,gapSeconds:62,accountPoints:5,accountMismatches:0},
   {marketTs:t2,sourceClockDeltaSeconds:1,gapSeconds:65,accountPoints:5,accountMismatches:0},
  ],
  publishedHypothesis:null,
 };
}
test("published research monitor is read-only scientific evidence and healthy source is NOT verified alpha",()=>{
 const s=parseResearchMonitor(fixture());
 const a=assessResearchMonitor(s,Date.parse(t2)+1000);
 assert.equal(a.stage,"RECORDING");
 assert.equal(a.scientificValidated,false);
 assert.equal(a.liveTradingEnabled,false);
 assert.equal(a.sourceAgeSeconds,1);
 assert.equal(a.wholeLedgerCountsAligned,true);
 assert.equal(a.latestAccountsReconciled,true);
 assert.ok(a.findings.includes("SOURCE_CLOCK_SKEW"));
 assert.equal(s.publishedHypothesis,null);
});
test("malicious protocol, exchange authenticity or real order claims are rejected",()=>{
 for(const change of [
   {protocol:"veto-research-monitor-999"},{researchAuthority:"VALIDATED"},
   {dataAuthenticity:"EXCHANGE_SIGNED"},{tradingEnabled:true},
   {expectedEquityPoints:12},{schemaVersion:2},{modelCount:22},
 ])assert.throws(()=>parseResearchMonitor({...fixture(),...change}),/INVALID/);
});
test("stale mark is a source alert, even when all observed ledger counts match",()=>{
 const s=parseResearchMonitor(fixture());
 const a=assessResearchMonitor(s,Date.parse(t2)+240_000);
 assert.equal(a.stage,"SOURCE_DELAYED");
 assert.ok(a.findings.includes("SOURCE_DELAYED"));
 assert.equal(a.wholeLedgerCountsAligned,true);
});
test("numerically equal event/portfolio total counts still require actual balance reconciliation",()=>{
 const s=fixture();
 s.mismatchedEquityRowsInWindow=1;
 s.latestAccountMismatchCount=1;
 s.recentWindow[2].accountMismatches=1;
 const a=assessResearchMonitor(parseResearchMonitor(s),Date.parse(t2));
 assert.equal(a.stage,"ACCOUNTING_HOLD");
 assert.equal(a.wholeLedgerCountsAligned,true);
 assert.equal(a.latestAccountsReconciled,false);
});
test("missing five model observations or false total count must block green evidence",()=>{
 const s=fixture();s.actualEquityPoints=14;s.incompleteMarkSets=1;
 s.recentWindow[1].accountPoints=4;
 const a=assessResearchMonitor(parseResearchMonitor(s),Date.parse(t2));
 assert.equal(a.stage,"ACCOUNTING_HOLD");
 assert.ok(a.findings.includes("EQUITY_ROW_COUNT_MISMATCH"));
 assert.ok(a.findings.includes("INCOMPLETE_RECENT_SOURCE_MARK"));
 const x=fixture();x.storedObservations=2;
 assert.equal(assessResearchMonitor(parseResearchMonitor(x),Date.parse(t2)).stage,"ACCOUNTING_HOLD");
});
test("gap bars use actual chronological difference and reveal missed market source windows",()=>{
 const f=fixture();
 const latest="2026-10-10T13:08:17.000Z";
 f.lastMarketTs=latest;f.actualLastMarketTs=latest;f.recentWindow[2].marketTs=latest;
 f.recentWindow[2].gapSeconds=315;f.samplingGapsOver240Seconds=1;
 f.largestSamplingGapSeconds=315;
 const a=assessResearchMonitor(parseResearchMonitor(f),Date.parse(latest));
 assert.equal(a.stage,"SAMPLING_WARNING");
 assert.ok(a.findings.includes("SAMPLING_GAPS_GT240"));
 f.recentWindow[2].gapSeconds=310;
 assert.throws(()=>parseResearchMonitor(f),/INCONSISTENT_MONITOR_INTERVAL/);
});
test("missing public evidence, historical rewrites or invented time ordering fail closed",()=>{
 const f=fixture();
 f.recentWindow[0].marketTs=t2;
 assert.throws(()=>parseResearchMonitor(f),/NON_MONOTONIC/);
 const x=fixture();x.recentWindow=[];
 assert.throws(()=>parseResearchMonitor(x),/INVALID_RESEARCH_MONITOR_PROTOCOL/);
 const y=fixture();y.publishedHypothesis={
   experimentKey:"H017_TEST",forecasts:1,scored:2,missedWorkerEvents:0,researchAuthority:"VALIDATED",
 };
 assert.throws(()=>parseResearchMonitor(y),/INVALID_PUBLISHED_HYPOTHESIS/);
});
test("public H017 registration pointer may appear ONLY as non-validated bounded counts",()=>{
 const f=fixture();f.publishedHypothesis={
   experimentKey:"H017_BTC_EXPERIMENT",
   forecasts:35,scored:30,missedWorkerEvents:2,researchAuthority:"NOT_VALIDATED",
 };
 const s=parseResearchMonitor(f);
 assert.equal(s.publishedHypothesis.forecasts,35);
 assert.equal(assessResearchMonitor(s,Date.parse(t2)).scientificValidated,false);
});
