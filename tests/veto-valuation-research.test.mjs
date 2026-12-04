import test from "node:test";
import assert from "node:assert/strict";
import {researchValuation} from "../src/domain/veto-valuation-research.ts";
const id="equity:XNAS:NVDA", cutoffMs=Date.parse("2026-12-01T12:00:00Z"), receipt="a".repeat(64);
const ctx={version:"financial-context-v1",instrument:{id,kind:"equity",currency:"USD"},cutoffMs,dataState:"OBSERVED",authorizesTrade:false,
 observation:{instrumentId:id,source:"SEC_EDGAR",observationKind:"FILING",evidenceId:receipt,availableMs:cutoffMs-60000}};
const equity={version:"equity-research-v1",state:"OBSERVED",instrumentId:id,cutoffMs,receiptId:receipt,authorizesTrade:false,
 annual:[{end:"2025-12-31",filed:"2026-02-20",freeCashFlow:25}]};
const inputs={currency:"USD",baseFcff:100,netDebt:70,years:5,sensitivityStep:.01,targetEnterpriseValue:800,
 scenarios:[{name:"BEAR",growth:-.05,discount:.12,terminalGrowth:0},{name:"BASE",growth:0,discount:.1,terminalGrowth:0},{name:"BULL",growth:.1,discount:.09,terminalGrowth:.02}]};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
test("existing DCF engine produces independent explicit assumptions and scenario bridge",()=>{
 const r=researchValuation(ctx,equity,inputs);assert.equal(r.state,"SCENARIO_ONLY");
 const [bear,base,bull]=r.scenarios;
 close(base.valuation.enterpriseValue,1000);close(base.valuation.equityValue,930);
 assert.ok(bear.valuation.enterpriseValue<1000&&bull.valuation.enterpriseValue>1000);
 assert.equal(r.reportReference.reportedOcfLessCapex,25);
 assert.equal(base.assumptions.baseFcff,100);assert.equal(r.assumptionSource,"USER_ASSUMPTIONS");
 assert.equal(r.authorizesTrade,false);
 close(r.sensitivity.rows[1].values[1],1000);close(r.enterpriseValueMargin,.2);
 assert.ok(r.impliedGrowth<0);
});
test("rejects absent mismatched stale or future filing receipts",()=>{
 for(const e of [null,{...equity,instrumentId:"other"},{...equity,receiptId:"b".repeat(64)},{...equity,cutoffMs:cutoffMs-1}])
  assert.equal(researchValuation(ctx,e,inputs).reason,"UNVERIFIED_REPORT");
 assert.equal(researchValuation({...ctx,dataState:"STALE"},equity,inputs).reason,"UNVERIFIED_REPORT");
 assert.equal(researchValuation({...ctx,observation:{...ctx.observation,availableMs:cutoffMs+1}},equity,inputs).reason,"UNVERIFIED_REPORT");
 assert.equal(researchValuation({...ctx,instrument:{...ctx.instrument,kind:"etf"}},equity,inputs).reason,"INVALID_SCOPE");
});
test("invalid inputs fail closed without silently substituting reported FCF",()=>{
 for(const extra of [{baseFcff:undefined},{baseFcff:0},{baseFcff:"100"},{netDebt:NaN},{currency:"EUR"},{years:2},{sensitivityStep:0},{targetEnterpriseValue:-1},
 {scenarios:inputs.scenarios.slice(1)},{scenarios:[inputs.scenarios[0],inputs.scenarios[1],inputs.scenarios[1]]},
 {scenarios:inputs.scenarios.map(s=>({...s,terminalGrowth:s.discount}))}])
  assert.equal(researchValuation(ctx,equity,{...inputs,...extra}).reason,"INVALID_ASSUMPTIONS");
});
test("scenario names cannot disguise reversed value ordering; target is optional",()=>{
 const bad={...inputs,scenarios:inputs.scenarios.map(s=>({...s,name:s.name==="BULL"?"BEAR":s.name==="BEAR"?"BULL":"BASE"}))};
 assert.equal(researchValuation(ctx,equity,bad).reason,"INCONSISTENT_SCENARIOS");
 const r=researchValuation(ctx,equity,{...inputs,targetEnterpriseValue:null});
 assert.equal(r.state,"SCENARIO_ONLY");assert.equal(r.impliedGrowth,null);assert.equal(r.enterpriseValueMargin,null);
});

test("valuation independently enforces conservative report availability at the archived capture",()=>{
 const captured=Date.parse("2026-12-01T00:01:00Z");
 const earlier={...ctx,observation:{...ctx.observation,availableMs:captured}};
 const report=equity.annual[0];
 const evaluate=(end,filed)=>researchValuation(earlier,{...equity,annual:[{...report,end,filed}]},inputs);
 assert.equal(evaluate("2025-12-31","2026-11-30").state,"SCENARIO_ONLY");
 assert.equal(evaluate("2026-11-30","2026-11-30").state,"SCENARIO_ONLY");
 for(const [end,filed] of [
  ["2025-12-31","2026-12-01"],["2025-12-31","2026-12-02"],
  ["2026-11-30","2026-11-29"],["2026-02-30","2026-03-01"],
  ["2025-12-31","2026-02-30"],["2025-12-31","2026-2-01"],
  ["2025-12-31","2026-11-30T00:00:00Z"],[null,"2026-11-30"],
 ]){
  const result=evaluate(end,filed);
  assert.equal(result.reason,"UNVERIFIED_REPORT");
  assert.deepEqual(result.scenarios,[]);
  assert.equal(result.receiptId,null);
 }
 const earlierCapture={...ctx,observation:{...ctx.observation,availableMs:Date.parse("2026-11-28T12:00:00Z")}};
 assert.equal(researchValuation(earlierCapture,{...equity,annual:[{...report,filed:"2026-11-29"}]},inputs).reason,"UNVERIFIED_REPORT");
});

test("uncertainty describes model sensitivity without inventing probabilities",()=>{
 const r=researchValuation(ctx,equity,inputs), u=r.uncertainty;
 assert.equal(u.basis,"DETERMINISTIC_SCENARIOS_NOT_PROBABILITIES");
 assert.equal(u.version,"valuation-uncertainty-v1");
 assert.deepEqual(u.scenarioEnterpriseValue,{min:r.scenarios[0].valuation.enterpriseValue,max:r.scenarios[2].valuation.enterpriseValue});
 close(u.baseTerminalValueShare,1/(1.1**5));
 close(u.baseDiscountLessTerminalGrowth,.1);
 assert.equal(u.terminalValueMajority,true);
 assert.equal(u.sensitivityStep,.01);
 assert.equal(u.sensitivityValidCells,9);
 assert.equal(u.sensitivityTotalCells,9);
 const values=r.sensitivity.rows.flatMap(row=>row.values);
 assert.deepEqual(u.sensitivityEnterpriseValue,{min:Math.min(...values),max:Math.max(...values)});
 assert.equal(researchValuation(ctx,null,inputs).uncertainty,null);
});
test("uncertainty excludes invalid sensitivity cells and handles non-dominant terminal value",()=>{
 const tight={...inputs,scenarios:[inputs.scenarios[0],{name:"BASE",growth:0,discount:.03,terminalGrowth:.02},
 {name:"BULL",growth:.1,discount:.03,terminalGrowth:.02}]};
 const r=researchValuation(ctx,equity,tight),u=r.uncertainty;
 assert.equal(r.state,"SCENARIO_ONLY");
 assert.equal(u.sensitivityValidCells,6);
 assert.equal(u.sensitivityTotalCells,9);
 const valid=r.sensitivity.rows.flatMap(row=>row.values).filter(v=>v!==null);
 assert.deepEqual(u.sensitivityEnterpriseValue,{min:Math.min(...valid),max:Math.max(...valid)});
 const low={...inputs,scenarios:[{name:"BEAR",growth:-.1,discount:.5,terminalGrowth:-.2},
 {name:"BASE",growth:0,discount:.5,terminalGrowth:-.2},{name:"BULL",growth:.1,discount:.5,terminalGrowth:-.2}]};
 assert.equal(researchValuation(ctx,equity,low).uncertainty.terminalValueMajority,false);
});
