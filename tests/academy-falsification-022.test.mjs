import assert from "node:assert/strict";
import test from "node:test";
import {syntheticDemo} from "../src/domain/education/research-lab.ts";
import {runDiscoveryBench} from "../src/domain/education/discovery-bench.ts";
import {createDiscoveryCapsule} from "../src/domain/education/discovery-capsule.ts";
import {
 FALSIFICATION_PROTOCOL,FALSIFICATION_IDS,runFalsification022,
} from "../src/domain/education/falsification-022.ts";

test("022 deterministic 5-stress falsification always locks TRAIN winner and keeps heldout regime in test",()=>{
 const original=syntheticDemo(),before=runDiscoveryBench(original);
 const a=runFalsification022(original),b=runFalsification022(original);
 assert.deepEqual(a,b);
 assert.equal(a.protocol,FALSIFICATION_PROTOCOL.id);
 assert.equal(a.scenarios.length,6);
 assert.equal(a.syntheticScenarios,5);
 assert.deepEqual(a.scenarios.map(x=>x.id),FALSIFICATION_IDS);
 assert.equal(a.frozenModel,before.selectedCandidate);
 assert.equal(a.originalImprovementMAE,before.improvementMAE);
 assert.equal(a.scenarios[0].improvementMAE,before.improvementMAE);
 assert.equal(a.scenarios[0].changedPrices,0);
 assert.ok(a.scenarios.slice(1).every(x=>x.winnerFrozen&&x.model===before.selectedCandidate));
 assert.ok(a.scenarios.slice(1).some(x=>x.changedPrices>0));
 assert.equal(a.lossesToBaseline,a.scenarios.slice(1).filter(x=>x.changedPrices>0&&x.improvementMAE<=0).length);
 assert.equal(a.ineffectiveStressScenarios,0);
 assert.equal(a.canTrade,false);
 assert.equal(a.statisticalValidation,false);
 assert.equal(a.independentlyReplicated,false);
 assert.equal(a.blindHoldout,false);
 assert.equal(a.sourceAuthenticated,false);
 assert.equal(a.automaticPromotion,false);
});
test("022 never mutates caller original series or claims stressed market candles are real",async()=>{
 const s=syntheticDemo();const before=JSON.stringify(s);
 const x=runFalsification022(s);
 assert.equal(JSON.stringify(s),before);
 assert.ok(x.scenarios.every(x=>x.sourceKind==="synthetic"));
 assert.equal(x.conclusion,"DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY");
 const capsule=await createDiscoveryCapsule(s);
 const y=runFalsification022(s);
 assert.equal(JSON.stringify(s),before);
 assert.deepEqual(x,y);
 assert.equal(capsule.payload.source.originalCategory,"synthetic");
});
test("flat price history shows ineffective shocks rather than fake financial significance",()=>{
 const s=syntheticDemo();
 const flat={...s,rows:s.rows.map(r=>({...r,close:100}))};
 const result=runFalsification022(flat);
 assert.equal(result.scenarios[0].improvementMAE,0);
 assert.equal(result.scenarios[0].simulatedVerdict,"NO_IMPROVEMENT");
 assert.equal(result.scenarios.find(x=>x.id==="VOLATILITY_UP_180").changedPrices,0);
 assert.equal(result.scenarios.find(x=>x.id==="VOLATILITY_DOWN_45").changedPrices,0);
 assert.equal(result.scenarios.find(x=>x.id==="PERIODIC_STALE_47").changedPrices,0);
 assert.ok(result.ineffectiveStressScenarios>=3);
 assert.equal(result.lossesToBaseline,result.scenarios.slice(1).filter(x=>x.changedPrices>0&&x.improvementMAE<=0).length);
 assert.equal(result.statisticalValidation,false);
});
test("122/022 rejects irregular timestamps and nonfinite source prices using original established math gates",()=>{
 const s=syntheticDemo(),rows=s.rows;
 assert.throws(()=>runFalsification022({...s,rows:rows.map((x,i)=>i===90?{...x,time:x.time+100}:x)}),/Missing|non-uniform/);
 assert.throws(()=>runFalsification022({...s,rows:rows.map((x,i)=>i===90?{...x,close:Infinity}:x)}),/Nonfinite/);
 assert.throws(()=>runFalsification022({...s,rows:rows.slice(0,110)}),/200–5000/);
});
test("OOS-only shocks affect the magnitude metric but never create a direction forecast or trading authority",()=>{
 const s=syntheticDemo(),x=runFalsification022(s);
 assert.notEqual(x.scenarios[2].improvementMAE,x.scenarios[0].improvementMAE);
 assert.equal(x.scenarios[3].changedPrices,1);
 assert.ok(x.scenarios[4].changedPrices>1);
 assert.equal("side" in x,false);
 assert.equal("buy" in x,false);
 assert.ok(x.scenarios.every(c=>Number.isFinite(c.modelMAE)&&Number.isFinite(c.baselineMAE)));
});
