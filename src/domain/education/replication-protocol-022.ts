/** H022 / immutable PUBLIC design admission. No research result exists yet.
 *
 * A browser showing a precommitted calendar cannot imply that data were
 * captured, independently attested or analyzed.
 */
export type FrozenReplicationSource={
 venue:"OKX"|"COINBASE";instrument:"BTC-USDT"|"BTC-USD";
 instrumentType:"SPOT";quoteCurrency:"USDT"|"USD";bar:"1H"|"ONE_HOUR";
 api:string;sourceIndependence:"SEPARATE_VENUE_NOT_INDEPENDENT_MACRO_REGIME";
 requiresSignedVenueReceipt:false;
};
export type FrozenReplicationProtocol={
 schemaVersion:1;protocol:"financial-frontier-independent-holdout-022-v1";
 experimentId:"H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1";
 registeredOn:"2026-10-10";
 status:"PRECOMMITTED_AWAITING_FUTURE_DATA";
 researchAuthority:"NOT_VALIDATED";
 independentlyPeerReviewed:false;liveTradingEnabled:false;
 predecessor:{
  hypothesis:"H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32";
  sameQuestion:true;sameHorizon:false;sameSamplingSource:false;
  assertion:"CROSS_HORIZON_PORTABILITY_TEST_NOT_DIRECT_H017_REPLICATION";
  h017Running:false;
 };
 question:string;nullHypothesis:string;
 predictor:{
  dataWindow:"CLOSED_1H_CANDLES";horizonSeconds:3600;
  baselineReturns:32;candidateReturns:8;
  formula:string;metric:"PAIRED_MSE_NEXT_ABSOLUTE_LOG_RETURN_BPS_SQUARED";
  difference:"baseline_squared_error_minus_challenger_squared_error";
  positiveDeltaInterpretation:"DESCRIPTIVELY_LOWER_CHALLENGER_SQUARED_ERROR_ONLY";
 };
 holdout:{
  startUtc:"2026-10-11T00:00:00Z";endExclusiveUtc:"2026-12-10T00:00:00Z";
  hoursExpected:1440;fullPeriodRequired:true;minimumPairedScoresPerVenue:1000;
  maximumMissingSourceFraction:0.05;
  noBackfillWithOtherVenue:true;noTuningDuringHoldout:true;
 };
 sources:FrozenReplicationSource[];
 exclusionRules:string[];
 aggregateRule:string;scientificInterpretation:string;endpointsDocs:string[];
 publication:{
  sourceCodeVersion:"H022_V1_FROZEN_LOGIC";resultJsonPublic:false;
  resultsVerified:false;firstRunUtc:null;observationCount:0;
 };
};
export type ReplicationPhase=
  "NOT_STARTED"|"FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED"|"WINDOW_ELAPSED_AWAITING_AUDIT";
export type ReplicationReadiness={
  phase:ReplicationPhase;plannedHoursPerVenue:1440;
  publishedScoredPairs:0;scientificValidated:false;independentPeerReview:false;
  chronologyElapsedPct:number;
  allowClaimReplication:false;
};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exact=(x:unknown,y:unknown)=>x===y;
const validateSource=(v:unknown,venue:"OKX"|"COINBASE")=>{
 if(!obj(v)||!exact(v["venue"],venue)||
    !exact(v["instrument"],venue==="OKX"?"BTC-USDT":"BTC-USD")||
    !exact(v["quoteCurrency"],venue==="OKX"?"USDT":"USD")||
    !exact(v["bar"],venue==="OKX"?"1H":"ONE_HOUR")||
    !exact(v["instrumentType"],"SPOT")||
    !exact(v["requiresSignedVenueReceipt"],false)||
    !exact(v["sourceIndependence"],"SEPARATE_VENUE_NOT_INDEPENDENT_MACRO_REGIME")||
    !exact(v["api"],venue==="OKX"?
      "https://www.okx.com/api/v5/market/history-candles":
      "https://api.coinbase.com/api/v3/brokerage/market/products/BTC-USD/candles"))
   throw new Error("H022_FROZEN_PROVIDER_MISMATCH");
};
export function parseH022Protocol(v:unknown):FrozenReplicationProtocol{
 if(!obj(v)||v["schemaVersion"]!==1||
   v["protocol"]!=="financial-frontier-independent-holdout-022-v1"||
   v["experimentId"]!=="H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1"||
   v["registeredOn"]!=="2026-10-10"||
   v["status"]!=="PRECOMMITTED_AWAITING_FUTURE_DATA"||
   v["researchAuthority"]!=="NOT_VALIDATED"||
   v["independentlyPeerReviewed"]!==false||v["liveTradingEnabled"]!==false)
   throw new Error("H022_FROZEN_DESIGN_MISMATCH");
 const p=v["predecessor"],m=v["predictor"],h=v["holdout"],pub=v["publication"];
 if(!obj(p)||p["hypothesis"]!=="H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32"||
   p["sameQuestion"]!==true||p["sameHorizon"]!==false||
   p["sameSamplingSource"]!==false||p["h017Running"]!==false||
   p["assertion"]!=="CROSS_HORIZON_PORTABILITY_TEST_NOT_DIRECT_H017_REPLICATION"||
   !obj(m)||m["dataWindow"]!=="CLOSED_1H_CANDLES"||
   m["horizonSeconds"]!==3600||m["baselineReturns"]!==32||m["candidateReturns"]!==8||
   m["metric"]!=="PAIRED_MSE_NEXT_ABSOLUTE_LOG_RETURN_BPS_SQUARED"||
   m["difference"]!=="baseline_squared_error_minus_challenger_squared_error"||
   m["positiveDeltaInterpretation"]!=="DESCRIPTIVELY_LOWER_CHALLENGER_SQUARED_ERROR_ONLY"||
   !obj(h)||h["startUtc"]!=="2026-10-11T00:00:00Z"||
   h["endExclusiveUtc"]!=="2026-12-10T00:00:00Z"||
   h["hoursExpected"]!==1440||h["minimumPairedScoresPerVenue"]!==1000||
   h["maximumMissingSourceFraction"]!==0.05||
   h["fullPeriodRequired"]!==true||
   h["noBackfillWithOtherVenue"]!==true||h["noTuningDuringHoldout"]!==true||
   !obj(pub)||pub["sourceCodeVersion"]!=="H022_V1_FROZEN_LOGIC"||
   pub["resultJsonPublic"]!==false||pub["resultsVerified"]!==false||
   pub["firstRunUtc"]!==null||pub["observationCount"]!==0||
   !Array.isArray(v["sources"])||v["sources"].length!==2||
   !Array.isArray(v["exclusionRules"])||v["exclusionRules"].length<5||
   typeof v["question"]!=="string"||!v["question"]||
   typeof v["nullHypothesis"]!=="string"||!v["nullHypothesis"])
   throw new Error("H022_FROZEN_DESIGN_MISMATCH");
 validateSource(v["sources"][0],"OKX");validateSource(v["sources"][1],"COINBASE");
 return v as FrozenReplicationProtocol;
}
export function evaluateH022Readiness(
  p:FrozenReplicationProtocol,nowMillis:number,
):ReplicationReadiness{
 if(!Number.isFinite(nowMillis))throw new Error("H022_INVALID_CLOCK");
 const start=Date.parse(p.holdout.startUtc),end=Date.parse(p.holdout.endExclusiveUtc);
 const chronologyElapsedPct=Math.max(0,Math.min(100,
   100*(nowMillis-start)/(end-start)));
 const phase:ReplicationPhase=nowMillis<start?"NOT_STARTED":
   nowMillis<end?"FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED":
   "WINDOW_ELAPSED_AWAITING_AUDIT";
 return {phase,chronologyElapsedPct,plannedHoursPerVenue:1440,
   publishedScoredPairs:0,scientificValidated:false,
   independentPeerReview:false,allowClaimReplication:false};
}
