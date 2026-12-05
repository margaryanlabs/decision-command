import assert from "node:assert/strict";
import test from "node:test";
import {comparePortfolioBenchmark,summarizePortfolioPerformance} from "../src/domain/veto-portfolio-performance.ts";
const csv=rows=>["date,value,external_flow",...rows].join("\n");

test("positive residual value is not a full loss",()=>{
 const r=summarizePortfolioPerformance(csv(["2025-01-01,1000000000000,0","2025-01-02,0.00001,0","2025-01-03,1000000000000,0"]));
 assert.ok(Math.abs(r.timeWeightedReturn)<1e-12);
 assert.ok(Math.abs(r.moneyWeightedReturn)<1e-12);
});
test("near-total loss and recovery must not introduce artificial performance",()=>{
 const r=summarizePortfolioPerformance(csv(["2025-01-01,1000000000000,0","2025-01-02,0.0001,0","2025-01-03,1000000000000,0"]));
 assert.ok(Math.abs(r.timeWeightedReturn)<1e-12);
});
test("benchmark risk uses positive growth factors even when displayed return rounds to minus one",()=>{
 const rows=[], index=["date,total_return_index,currency"];
 for(let i=0;i<=12;i++){
  const date=new Date(Date.UTC(2024,i+1,0)).toISOString().slice(0,10);
  rows.push(`${date},${i===1?"0.00001":"1000000000000"},0`);
  index.push(`${date},100,USD`);
 }
 const risk=comparePortfolioBenchmark(summarizePortfolioPerformance(csv(rows)),index.join("\n"),"USD").risk;
 const active=[1e-17-1,1e17-1,...Array(10).fill(0)];
 const mean=active.reduce((a,b)=>a+b,0)/12;
 const expected=Math.sqrt(12*active.reduce((a,b)=>a+(b-mean)**2,0)/11);
 assert.equal(risk.status,"ready");
 assert.ok(Math.abs(risk.trackingError/expected-1)<1e-12);
 assert.ok(Math.abs(risk.informationRatio-12*mean/expected)<1e-12);
});
test("unrepresentably small positive cumulative growth fails with range error",()=>{
 const rows=["2025-01-01,1000000000000,0"];
 for(let i=1;i<=60;i++){
  const date=new Date(Date.UTC(2025,0,i+1)).toISOString().slice(0,10);
  rows.push(i%2?`${date},0.00001,0`:`${date},1000000000000,999999999999`);
 }
 assert.throws(()=>summarizePortfolioPerformance(csv(rows)),/RETURN_RANGE_EXCEEDED/);
});
test("actual total loss remains distinct from a positive residual",()=>{
 const rows=["2025-01-01,100,0","2025-01-02,0,0"];
 const r=summarizePortfolioPerformance(csv(rows));
 assert.equal(r.timeWeightedReturn,-1);
 assert.equal(r.maxDrawdown,1);
 assert.throws(()=>summarizePortfolioPerformance(csv([...rows,"2025-01-03,100,100"])),/RETURN_AFTER_FULL_LOSS/);
});
