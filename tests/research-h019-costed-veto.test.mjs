import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculateH019,H019_SCENARIOS,serializeH019} from "../src/domain/research-h019-costed-veto.ts";
const HOUR=3600000,base=Date.parse("2026-09-20T00:00:00Z");
function fixture({count=240,horizon=1,status="OBSERVED",mixed=true,venue="Hyperliquid"}={}){
 const observations=Array.from({length:count},(_,i)=>{
  const at=base+i*horizon*HOUR,decision=!mixed?"WAIT":i%3===0?"VETO":"WAIT";
  return {at,forwardCloseAt:at+horizon*HOUR,decision,stateAgeSeconds:240,
   realizedMarketReturnBps:(i%3===0?-15:20)+(i%5),reason:"TEST_ONLY",
   slug:"btc-test-"+i};
 });
 return {status,instrument:"BTC",venue,horizon,sampledEvents:count,invalidEvents:0,
  publicationWindow:{start:new Date(base-300000).toISOString(),end:new Date(base+count*horizon*HOUR).toISOString()},
  candleWindow:{start:new Date(base).toISOString(),end:new Date(base+(count+1)*horizon*HOUR).toISOString()},
  eventCapReached:false,totalAnchors:count,eligibleAnchors:count,excludedStale:0,
  excludedNoPriorEvent:0,excludedMissingTarget:0,observations,summaries:[],limitations:[]};
}
test("fixed explicit cost assumptions are not passed off as verified exchange fee schedules",()=>{
 assert.deepEqual(H019_SCENARIOS.map(x=>x.id),["ZERO","ILLUSTRATIVE","STRESS"]);
 const s=calculateH019(fixture());
 assert.equal(s.status,"DESCRIPTIVE_ONLY");
 assert.deepEqual(s.scenarios.map(x=>x.costRoundtripBps),[0,16.5,37]);
 assert.equal(s.independentHoldout,false);
 assert.equal(s.selectedAnchors,240);
});
test("hypothetical cash-minus-long advantage is not an actual VETO saving",()=>{
 const s=calculateH019(fixture());
 const v=s.scenarios[0].cohorts.find(x=>x.decision==="VETO");
 const w=s.scenarios[0].cohorts.find(x=>x.decision==="WAIT");
 assert.equal(v.count,80);assert.equal(w.count,160);
 assert.ok(v.meanLongNetBps<0);assert.ok(w.meanLongNetBps>0);
 assert.equal(v.meanFlatMinusLongBps,-v.meanLongNetBps);
 assert.equal(v.benchmarkLossSharePercent,100);
 assert.equal(w.benchmarkLossSharePercent,0);
 const vv=s.scenarios[1].cohorts.find(x=>x.decision==="VETO");
 assert.ok(Math.abs(vv.meanLongNetBps-v.meanLongNetBps+16.5)<1e-9);
});
test("fixed label shifts preserve cohort counts and equal costs cannot improve gross directional separation",()=>{
 const s=calculateH019(fixture());
 for(const scenario of s.scenarios){
  assert.ok(scenario.observedWaitMinusVetoGrossBps>0);
  assert.equal(scenario.observedWaitMinusVetoGrossBps,s.scenarios[0].observedWaitMinusVetoGrossBps);
  assert.equal(scenario.negativeControlShift7Bps,s.scenarios[0].negativeControlShift7Bps);
  assert.equal(scenario.negativeControlShift19Bps,s.scenarios[0].negativeControlShift19Bps);
  assert.ok(Number.isFinite(scenario.negativeControlShift19Bps));
 }
 assert.equal(s.distinctUtcDays,10);
});
test("insufficient, one-state or already insufficient H018 source never clears descriptive gate",()=>{
 for(const x of [fixture({count:30}),fixture({count:240,mixed:false}),fixture({count:240,status:"INSUFFICIENT"})]){
  const s=calculateH019(x);
  assert.equal(s.status,"THIN_COHORT");
  assert.equal(s.scenarios[0].observedWaitMinusVetoGrossBps,null);
 }
 const four=calculateH019(fixture({count:60,horizon:4}));
 assert.equal(four.status,"DESCRIPTIVE_ONLY");
 assert.equal(four.scenarios[1].costRoundtripBps,18);
 assert.equal(four.scenarios[2].costRoundtripBps,43);
});
test("untrusted market provenance, tampering, overlapping anchors and invalid future return fail closed",()=>{
 const valid=fixture();
 assert.equal(calculateH019({...valid,venue:"PRIVATE_FILL"}).status,"INVALID_INPUT");
 assert.equal(calculateH019({...valid,instrument:"DOGE"}).status,"INVALID_INPUT");
 assert.equal(calculateH019({...valid,status:"INVALID_SOURCE"}).status,"INVALID_INPUT");
 assert.equal(calculateH019({...valid,eligibleAnchors:241}).status,"INVALID_INPUT");
 assert.equal(calculateH019({...valid,horizon:7}).status,"INVALID_INPUT");
 const e=valid.observations.map(x=>({...x}));e[0].forwardCloseAt=e[0].at;
 assert.equal(calculateH019({...valid,observations:e}).status,"INVALID_INPUT");
 const dup=valid.observations.map(x=>({...x}));dup[1].at=dup[0].at;
 assert.equal(calculateH019({...valid,observations:dup}).status,"INVALID_INPUT");
 const leak=valid.observations.map(x=>({...x}));leak[0].stateAgeSeconds=-1;
 assert.equal(calculateH019({...valid,observations:leak}).status,"INVALID_INPUT");
 const bad=valid.observations.map(x=>({...x}));bad[0].realizedMarketReturnBps=NaN;
 assert.equal(calculateH019({...valid,observations:bad}).status,"INVALID_INPUT");
});
test("receipt discloses preselected assumptions and never represents independent validation",()=>{
 const s=calculateH019(fixture({count:60,horizon:4}));
 const cap=serializeH019(s,"2026-10-10T18:00:00Z");
 assert.equal(cap.schema,"veto-h019-costed-cash-vs-always-long-v1");
 assert.equal(cap.method.profiles.length,3);
 assert.match(cap.method.noAuthority,/never a trading recommendation/);
 assert.doesNotMatch(JSON.stringify(cap),/service_role|private_key|wallet_address|api_secret/);
});
test("H019 is read-only H018 downstream, with no requests, exchange credentials or execution pathways",()=>{
 const ui=readFileSync("src/components/research/h019-costed-veto-panel.tsx","utf8");
 const parent=readFileSync("src/components/research/h018-point-in-time-panel.tsx","utf8");
 const model=readFileSync("src/domain/research-h019-costed-veto.ts","utf8");
 const doc=readFileSync("education/research/h019-costed-abstention-counterfactual.md","utf8");
 assert.match(parent,/<H019CostedVetoPanel report=\{report\} ru=\{ru\}\/>/);
 assert.match(ui,/calculateH019\(report\)/);
 assert.match(ui,/No actual or virtual order placed/);
 assert.match(doc,/NO CLAIM OF REAL AVOIDED LOSSES/);
 assert.doesNotMatch(ui,/submitOrder|executeTrade|service_role|fetch\(/);
 assert.doesNotMatch(model,/executeTrade|submitOrder|service_role|supabase/);
});
