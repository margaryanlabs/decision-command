import assert from "node:assert/strict";
import test from "node:test";
import {syntheticDemo,DataValidationError} from "../src/domain/education/research-lab.ts";
import {runDiscoveryBench,DISCOVERY_PROTOCOL,discoveryCore} from "../src/domain/education/discovery-bench.ts";

test("candidate selection is chronological, strictly train-only, never tuned on OOS",()=>{
 const series=syntheticDemo(),first=runDiscoveryBench(series);
 const boundary=Math.floor(series.rows.length*.6);
 const changed={...series,rows:series.rows.map((r,i)=>i<=boundary?{...r}:{...r,close:r.close*(i%2?1.20:.82)})};
 const second=runDiscoveryBench(changed);
 assert.equal(first.trainBoundary,boundary);
 assert.equal(first.selectedCandidate,second.selectedCandidate);
 assert.deepEqual(first.trainCandidates,second.trainCandidates);
 assert.equal(first.rows[0].baselinePrediction,second.rows[0].baselinePrediction);
 assert.equal(first.rows[0].candidatePrediction,second.rows[0].candidatePrediction);
 assert.notEqual(first.rows[0].actualNextAbsPercent,second.rows[0].actualNextAbsPercent);
});
test("every prediction uses only closes through t, against next return at t+1",()=>{
 const source=syntheticDemo(),r=runDiscoveryBench(source);
 assert.equal(r.rows.length,source.rows.length-1-r.trainBoundary);
 assert.equal(r.rows[0].timeUtc,new Date(source.rows[r.trainBoundary].time).toISOString());
 assert.equal(r.validation,"NOT_STATISTICALLY_VALIDATED");
 assert.equal(r.canTrade,false);
 assert.equal(r.humanReviewRequired,true);
 for(const item of r.rows){
   const expected=100*Math.abs(Math.log(source.rows[item.t+1].close/source.rows[item.t].close));
   assert.ok(Math.abs(expected-item.actualNextAbsPercent)<1e-12);
   assert.ok(Math.abs(item.improvement-(item.baselineAbsoluteError-item.candidateAbsoluteError))<1e-12);
 }
});
test("candidate lineup fixed and no p-hacking into unannounced families",()=>{
 const a=runDiscoveryBench(syntheticDemo()),b=runDiscoveryBench(syntheticDemo());
 assert.deepEqual(a,b);
 assert.deepEqual(DISCOVERY_PROTOCOL.candidates,["EWMA_FAST_035","EWMA_SLOW_008","SMA30_ABS_RETURN"]);
 assert.equal(a.trainCandidates.length,3);
 assert.ok(DISCOVERY_PROTOCOL.candidates.includes(a.selectedCandidate));
 assert.ok(a.rows.every(row=>Number.isFinite(row.baselinePrediction)&&Number.isFinite(row.candidatePrediction)));
 const rep=a.blockBootstrapExploratory90;
 assert.ok(rep&&rep.replicates===400&&rep.lower<=rep.upper);
 assert.equal(discoveryCore(a).validation,"NOT_STATISTICALLY_VALIDATED");
});
test("flat data yields no improvement and never an imaginary edge",()=>{
 const base=Date.UTC(2024,0,1);
 const s={kind:"synthetic",label:"flat",rows:Array.from({length:240},(_,i)=>({time:base+i*86400000,close:100}))};
 const r=runDiscoveryBench(s);
 assert.equal(r.selectedCandidate,"EWMA_FAST_035");
 assert.equal(r.baselineMAE,0);
 assert.equal(r.candidateMAE,0);
 assert.equal(r.improvementMAE,0);
 assert.equal(r.improvementPercentOfBaseline,null);
 assert.equal(r.verdict,"NO_IMPROVEMENT");
});
test("zero-information system rejects irregular/invalid series rather than repairing",()=>{
 const s=syntheticDemo();
 assert.throws(()=>runDiscoveryBench({...s,rows:s.rows.slice(0,199)}),DataValidationError);
 assert.throws(()=>runDiscoveryBench({...s,rows:s.rows.map((x,i)=>i===101?{...x,time:x.time+200}:x)}),/Missing, duplicated/);
 assert.throws(()=>runDiscoveryBench({...s,rows:s.rows.map((x,i)=>i===10?{...x,close:0}:x)}),/Nonfinite or nonpositive/);
 assert.throws(()=>runDiscoveryBench({...s,rows:s.rows.map((x,i)=>i===10?{...x,close:Infinity}:x)}),DataValidationError);
 assert.throws(()=>runDiscoveryBench({...s,kind:"unknown"}),/Unsupported source kind/);
});
