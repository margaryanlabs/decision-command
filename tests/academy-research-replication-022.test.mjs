import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseH022Protocol,evaluateH022Readiness} from "../src/domain/education/replication-protocol-022.ts";

function protocol(){
 const path=new URL("../public/research/replication-022-protocol.json",import.meta.url);
 return JSON.parse(readFileSync(path,"utf8"));
}
test("H022 production manifest is precommitted BEFORE 11 October 2026 and contains no fabricated observations",()=>{
 const s=parseH022Protocol(protocol());
 assert.equal(s.registeredOn,"2026-10-10");
 assert.equal(s.holdout.startUtc,"2026-10-11T00:00:00Z");
 assert.equal(s.holdout.endExclusiveUtc,"2026-12-10T00:00:00Z");
 assert.equal(s.holdout.hoursExpected,1440);
 assert.equal(s.publication.resultJsonPublic,false);
 assert.equal(s.publication.resultsVerified,false);
 assert.equal(s.publication.observationCount,0);
 assert.equal(s.researchAuthority,"NOT_VALIDATED");
 assert.equal(s.independentlyPeerReviewed,false);
 assert.equal(s.liveTradingEnabled,false);
});
test("hourly cross-horizon experiment explicitly is NOT a direct minute-level H017 replication",()=>{
 const s=parseH022Protocol(protocol());
 assert.equal(s.predecessor.sameQuestion,true);
 assert.equal(s.predecessor.sameHorizon,false);
 assert.equal(s.predecessor.sameSamplingSource,false);
 assert.equal(s.predecessor.h017Running,false);
 assert.ok(s.sources.every(x=>x.sourceIndependence==="SEPARATE_VENUE_NOT_INDEPENDENT_MACRO_REGIME"));
});
test("study frozen 8 vs 32, exactly two external venues, fixed 60-day UTC hour holdout",()=>{
 const s=parseH022Protocol(protocol());
 assert.equal(s.predictor.baselineReturns,32);
 assert.equal(s.predictor.candidateReturns,8);
 assert.equal(s.predictor.horizonSeconds,3600);
 assert.equal(s.sources.length,2);
 assert.deepEqual(s.sources.map(x=>x.venue),["OKX","COINBASE"]);
 assert.equal((Date.parse(s.holdout.endExclusiveUtc)-Date.parse(s.holdout.startUtc))/3600000,1440);
});
test("no calendar phase ever grants verified predictive edge or external review",()=>{
 const s=parseH022Protocol(protocol());
 const clocks=["2026-10-10T18:00:00Z","2026-10-11T00:00:00Z",
   "2026-11-01T00:00:00Z","2026-12-10T00:00:00Z","2028-01-01T00:00:00Z"];
 const states=clocks.map(v=>evaluateH022Readiness(s,Date.parse(v)));
 assert.deepEqual(states.map(v=>v.phase),[
  "NOT_STARTED","FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED",
  "FUTURE_WINDOW_OPEN_EVIDENCE_NOT_PUBLISHED",
  "WINDOW_ELAPSED_AWAITING_AUDIT","WINDOW_ELAPSED_AWAITING_AUDIT",
 ]);
 assert.equal(states[0].chronologyElapsedPct,0);
 assert.equal(states[3].chronologyElapsedPct,100);
 assert.ok(states.every(v=>!v.scientificValidated&&!v.independentPeerReview&&
   !v.allowClaimReplication&&v.publishedScoredPairs===0));
});
test("fake validation, signed venue claim and swapped endpoint are rejected",()=>{
 const m=protocol();
 for(const fake of [
   {researchAuthority:"VALIDATED"},{independentlyPeerReviewed:true},
   {liveTradingEnabled:true},{status:"SCIENTIFICALLY_CONFIRMED"},
   {registeredOn:"2026-12-10"},
 ]){
   assert.throws(()=>parseH022Protocol({...m,...fake}),/H022_FROZEN_DESIGN_MISMATCH/);
 }
 const x=protocol();x.sources[0].api="https://evil.example";
 assert.throws(()=>parseH022Protocol(x),/H022_FROZEN_PROVIDER_MISMATCH/);
 const y=protocol();y.sources[1].requiresSignedVenueReceipt=true;
 assert.throws(()=>parseH022Protocol(y),/H022_FROZEN_PROVIDER_MISMATCH/);
});
test("spoofing future outcomes or loosening missing-data criteria cannot silently pass",()=>{
 const a=protocol();a.publication.observationCount=1500;
 assert.throws(()=>parseH022Protocol(a),/H022_FROZEN_DESIGN_MISMATCH/);
 const b=protocol();b.holdout.maximumMissingSourceFraction=0.5;
 assert.throws(()=>parseH022Protocol(b),/H022_FROZEN_DESIGN_MISMATCH/);
 const c=protocol();c.holdout.minimumPairedScoresPerVenue=2;
 assert.throws(()=>parseH022Protocol(c),/H022_FROZEN_DESIGN_MISMATCH/);
 const d=protocol();d.predecessor.sameHorizon=true;
 assert.throws(()=>parseH022Protocol(d),/H022_FROZEN_DESIGN_MISMATCH/);
 const e=protocol();e.sources.pop();
 assert.throws(()=>parseH022Protocol(e),/H022_FROZEN_DESIGN_MISMATCH/);
});
test("non-finite clock cannot manufacture a future completed holdout",()=>{
 assert.throws(()=>evaluateH022Readiness(parseH022Protocol(protocol()),Number.NaN),/H022_INVALID_CLOCK/);
});
