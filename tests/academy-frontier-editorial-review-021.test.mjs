import test from "node:test";
import assert from "node:assert/strict";
import {reviewPublishedFrontierLedger} from "../src/domain/education/frontier-editorial-review-021.ts";
function record(id,status,baseline,challenger,ci){
 return {
   id,title_ru:"Проверка риска",title_en:"Risk study",result_ru:"Научное исследование не подтвердило закон рынка.",
   result_en:"This did not independently validate a new market law.",
   source:"https://github.com/margaryanlabs/decision-command/pull/447",
   type:status==="AWAITING_DATA"?"DIRECT_L2_HYPOTHESIS":"HISTORICAL_TEST",
   status,data_class:status==="AWAITING_DATA"?"NO_DIRECT_L2_TEST":"REAL_HISTORICAL",
   observations:status==="AWAITING_DATA"?null:2685,baseline_brier:baseline,challenger_brier:challenger,delta_ci_95:ci,
 };
}
function ledger(){
 return {schema_version:"frontier-public-v1",publication_mode:"VERSIONED_EDITORIAL_LEDGER",published_at:"2026-10-10T11:25:09Z",
 studies:[
   record("E0","INCONCLUSIVE",0.113702,0.114072,[-0.000172,0.000952]),
   record("E1","AWAITING_DATA",null,null,null),
   record("E2B","NOT_CONFIRMED",0.103966,0.105158,[0.000311,0.002211]),
   record("E2C","EXPLORATORY",0.105277,0.104235,[-0.00178,-0.000297]),
 ]};
}
test("conservative historical review detects missing L2 and crossing-zero intervals",()=>{
 const a=reviewPublishedFrontierLedger(ledger());
 assert.equal(a.totalStudies,4);
 assert.equal(a.withHistoricalObservations,3);
 assert.equal(a.awaitingDirectData,1);
 assert.equal(a.intervalsIncludingZero,1);
 assert.equal(a.descriptiveIntervalsExcludingZero,2);
 assert.equal(a.independentlyValidated,0);
 assert.equal(a.studies.find(s=>s.id==="E1").review,"MISSING_DIRECT_DATA");
 assert.equal(a.studies.find(s=>s.id==="E0").review,"DESCRIPTIVE_INTERVAL_INCLUDES_ZERO");
 assert.ok(a.studies.every(x=>x.validated===false&&x.independentReplication===false));
});
test("even the apparent E2C improvement with non-zero interval is NOT independent alpha",()=>{
 const s=reviewPublishedFrontierLedger(ledger()).studies.find(x=>x.id==="E2C");
 assert.ok(s.brierDelta<0);
 assert.equal(s.review,"DESCRIPTIVE_NONZERO_NOT_REPLICATED");
 assert.equal(s.validated,false);
 assert.equal(s.observationCount,2685);
});
test("negative lower CI or positive lower CI never implies causal validation",()=>{
 const a=reviewPublishedFrontierLedger(ledger());
 assert.equal(a.studies.find(x=>x.id==="E2B").review,"DESCRIPTIVE_NONZERO_NOT_REPLICATED");
 assert.ok(a.studies.find(x=>x.id==="E2B").brierDelta>0);
 assert.equal(a.studies.find(x=>x.id==="E2B").independentReplication,false);
});
test("cannot inject fake numeric evidence for an untested Level-2 hypothesis",()=>{
 const x=ledger();x.studies[1].delta_ci_95=[-0.001,0.003];
 assert.throws(()=>reviewPublishedFrontierLedger(x),/MISSING_DIRECT_TEST/);
});
test("strict public schema rejects forged sources, invalid CI, duplicates and broken numbers",()=>{
 const x=ledger();x.studies[2].source="https://unknown.invalid/research";
 assert.throws(()=>reviewPublishedFrontierLedger(x),/UNTRUSTED/);
 const y=ledger();y.studies[2].delta_ci_95=[0.5,-0.5];
 assert.throws(()=>reviewPublishedFrontierLedger(y),/UNTRUSTED/);
 const z=ledger();z.studies[1].id="E0";
 assert.throws(()=>reviewPublishedFrontierLedger(z),/UNTRUSTED/);
 const q=ledger();q.studies[0].baseline_brier=Number.NaN;
 assert.throws(()=>reviewPublishedFrontierLedger(q),/UNTRUSTED/);
});
