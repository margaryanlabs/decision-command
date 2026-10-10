import assert from "node:assert/strict";
import test from "node:test";
import {parseResearchMonitor} from "../src/domain/education/research-monitor-020.ts";
import {parseH017Report} from "../src/domain/education/h017-public.ts";
import {reviewScientificEvidence} from "../src/domain/education/research-peer-review-021.ts";
const T="2026-10-10T13:02:00.000Z",U="2026-10-10T13:03:07.000Z";
function monitor(){
 return parseResearchMonitor({
  schemaVersion:1,protocol:"veto-research-monitor-020",
  researchAuthority:"NOT_VALIDATED",dataAuthenticity:"UNVERIFIED_CANONICAL_FEATURE",
  tradingEnabled:false,runKey:"VETO_BTC_FWD_20261010_01",symbol:"BTC",status:"ACTIVE",
  serverTime:"2026-10-10T13:03:09Z",precommittedAt:"2026-10-10T13:00:00Z",
  lastMarketTs:U,lastReceivedAt:U,actualLastMarketTs:U,
  reportedObservations:2,storedObservations:2,modelCount:5,
  expectedEquityPoints:10,actualEquityPoints:10,modeledFills:1,
  displayedWindowCount:2,samplingGapsOver240Seconds:0,
  largestSamplingGapSeconds:67,negativeSourceClockCount:0,
  medianSourceClockDeltaSeconds:0.5,
  incompleteMarkSets:0,mismatchedEquityRowsInWindow:0,latestAccountMismatchCount:0,
  recentWindow:[
   {marketTs:T,sourceClockDeltaSeconds:1,gapSeconds:null,accountPoints:5,accountMismatches:0},
   {marketTs:U,sourceClockDeltaSeconds:0.5,gapSeconds:67,accountPoints:5,accountMismatches:0},
  ],publishedHypothesis:null,
 });
}
const RUN="VETO_BTC_FWD_20261010_01";
function hypothesis(overrides={}){
 return parseH017Report({
  schemaVersion:1,experimentKey:"H017_BTC_20261010_TEST",sourceRunKey:RUN,
  protocol:"financial-frontier-h017-v1",
  hypothesis:"H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32",
  symbol:"BTC",sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED",
  preregisteredAt:"2026-10-01T10:00:00Z",
  primaryMetric:"PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS",
  metricDirection:"HIGHER_DELTA_FAVORS_CHALLENGER",
  baselineWindow:32,challengerWindow:8,minScoredForecasts:1000,minObservationDays:7,
  sourceAuthenticity:"NOT_INDEPENDENTLY_ATTESTED",researchAuthority:"NOT_VALIDATED",
  liveTradingEnabled:false,forecastCount:1000,scoredCount:1000,
  censoredCount:0,missedWorkerCount:0,
  meanBaselineSquaredErrorBps2:8,meanChallengerSquaredErrorBps2:4,
  observedDeltaBps2:4,lastForecastTs:"2026-10-10T12:00:00Z",
  lastFrozenForecast:{forecastTs:"2026-10-10T12:00:00Z",
    referencePrice:100000,baselineBps:5,challengerBps:4},
  recentResults:[],...overrides,
 });
}
function gate(s,id){const x=s.gates.find(g=>g.id===id);assert.ok(x,"missing "+id);return x;}
test("internal review is never misrepresented as independent peer review or a validated alpha",()=>{
 const r=reviewScientificEvidence(monitor(),null,Date.parse(U)+1000);
 assert.equal(r.protocol,"veto-research-peer-review-021");
 assert.equal(r.reviewClass,"AUTOMATED_INTERNAL_METHODOLOGY_REVIEW");
 assert.equal(r.gates.length,11);
 assert.equal(Object.values(r.statusCounts).reduce((a,b)=>a+b),11);
 assert.equal(r.independentPeerReviewed,false);
 assert.equal(r.statisticallyValidated,false);
 assert.equal(r.liveTradingEnabled,false);
 assert.equal(r.researchAuthority,"NOT_VALIDATED");
 assert.equal(gate(r,"SOURCE_RECORDS").disposition,"PASS_INTERNAL");
 assert.equal(gate(r,"ACCOUNT_RECONCILIATION").disposition,"PASS_INTERNAL");
 for(const id of ["SOURCE_PROVENANCE","STATISTICAL_DESIGN","MULTIPLE_TESTING","REPLICATION","EXECUTION_REALITY"])
   assert.equal(gate(r,id).disposition,"BLOCKED");
 for(const id of ["PREREGISTRATION","PROSPECTIVE_SAMPLE","MISSINGNESS"])
   assert.equal(gate(r,id).disposition,"NOT_RUN");
 assert.equal(r.scoredH017,null);
 assert.equal(r.timeline.length,2);
});
test("missing source and unregistered H017 never masquerade as zero-performance evidence",()=>{
 const r=reviewScientificEvidence(null,null,Date.parse(U));
 assert.equal(r.verdict,"NOT_ASSESSABLE");
 assert.equal(r.observedSourceEvents,null);
 assert.equal(r.scoredH017,null);
 assert.equal(r.timeline.length,0);
 assert.equal(gate(r,"SOURCE_RECORDS").disposition,"NOT_RUN");
 assert.equal(gate(r,"PREREGISTRATION").disposition,"NOT_RUN");
});
test("stale or inconsistent money ledger cannot pass the internal evidence gate",()=>{
 const m=monitor();
 m.actualEquityPoints=8;
 m.latestAccountMismatchCount=1;
 const r=reviewScientificEvidence(m,null,Date.parse(U)+300000);
 assert.equal(gate(r,"SOURCE_RECORDS").disposition,"BLOCKED");
 assert.equal(gate(r,"ACCOUNT_RECONCILIATION").disposition,"BLOCKED");
 assert.equal(gate(r,"SOURCE_FRESHNESS").disposition,"BLOCKED");
 assert.equal(r.verdict,"ISSUES_FOUND");
});
test("even a positive H017 loss difference with >=1000 outcomes for seven days has NO science proof",()=>{
 const r=reviewScientificEvidence(monitor(),hypothesis(),Date.parse(U)+1000);
 assert.equal(gate(r,"PREREGISTRATION").disposition,"PASS_INTERNAL");
 assert.equal(gate(r,"PROSPECTIVE_SAMPLE").disposition,"PASS_INTERNAL");
 assert.equal(gate(r,"MISSINGNESS").disposition,"PASS_INTERNAL");
 assert.equal(gate(r,"STATISTICAL_DESIGN").disposition,"BLOCKED");
 assert.equal(gate(r,"MULTIPLE_TESTING").disposition,"BLOCKED");
 assert.equal(gate(r,"REPLICATION").disposition,"BLOCKED");
 assert.equal(r.deltaH017Bps2,4);
 assert.equal(r.statisticallyValidated,false);
});
test("external false cross-run join is rejected rather than combining unrelated marks/outcomes",()=>{
 const different=hypothesis({sourceRunKey:"OTHER_PAPER_DATA_014"});
 assert.throws(()=>reviewScientificEvidence(monitor(),different,Date.parse(U)),
   /CROSS_EXPERIMENT_REVIEW_FORBIDDEN/);
});
test("H017 missingness and worker downtime are preserved in the review verdict",()=>{
 const h=hypothesis({forecastCount:1010,scoredCount:1000,censoredCount:10,missedWorkerCount:2});
 const r=reviewScientificEvidence(monitor(),h,Date.parse(U));
 assert.equal(gate(r,"MISSINGNESS").disposition,"BLOCKED");
 assert.equal(gate(r,"PROSPECTIVE_SAMPLE").disposition,"PASS_INTERNAL");
 assert.equal(r.independentPeerReviewed,false);
 const censored=hypothesis({forecastCount:1010,scoredCount:1000,censoredCount:10,missedWorkerCount:0});
 assert.equal(gate(reviewScientificEvidence(monitor(),censored,Date.parse(U)),"MISSINGNESS").disposition,"WARNING");
});
test("future clock, negative source clock age and sampling gaps cannot be shown as clean",()=>{
 const m=monitor();m.samplingGapsOver240Seconds=1;m.negativeSourceClockCount=3;
 const r=reviewScientificEvidence(m,null,Date.parse(U));
 assert.equal(gate(r,"SOURCE_FRESHNESS").disposition,"WARNING");
 const future=reviewScientificEvidence(m,null,Date.parse(U)-20000);
 assert.equal(gate(future,"SOURCE_FRESHNESS").disposition,"BLOCKED");
});
test("invalid wall-clock review request is forbidden and produces no claim",()=>{
 assert.throws(()=>reviewScientificEvidence(monitor(),null,Number.NaN),/INVALID_REVIEW_TIME/);
});
