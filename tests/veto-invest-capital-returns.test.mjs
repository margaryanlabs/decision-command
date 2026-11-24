import test from "node:test";
import assert from "node:assert/strict";
import {capitalReturns} from "../src/domain/veto-invest-capital-returns.ts";

const report=()=>({start:"2025-01-01",end:"2025-12-31",openingBalance:{date:"2024-12-31",assets:100,equity:40},values:{assets:200,equity:60,netIncome:15,operatingIncome:25,depreciationAmortization:5,longTermDebtCurrent:10,longTermDebtNoncurrent:50}});
test("average opening and closing balances, scoped debt and operating EBITDA proxy",()=>{
  const r=capitalReturns(report());
  assert.deepEqual(r,{roa:.1,roe:.3,longTermDebt:60,longTermDebtToEquity:1,operatingEbitdaProxy:30,longTermDebtToOperatingEbitda:2});
});
test("quarterly returns are not annualized and annual leverage is withheld",()=>{
  const r=capitalReturns({...report(),end:"2025-03-31"});
  assert.equal(r.roa,.1);assert.equal(r.roe,.3);assert.equal(r.longTermDebtToOperatingEbitda,null);
});
test("missing debt component and negative equity do not create false leverage",()=>{
  const a=report();a.values.longTermDebtCurrent=null;a.values.equity=-10;
  const r=capitalReturns(a);
  assert.equal(r.longTermDebt,null);assert.equal(r.roe,null);assert.equal(r.longTermDebtToEquity,null);
});
test("wrong opening date and nonpositive EBITDA withhold dependent ratios",()=>{
  const a=report();a.openingBalance.date="2024-12-30";a.values.operatingIncome=-10;
  const r=capitalReturns(a);assert.equal(r.roa,null);assert.equal(r.roe,null);
  assert.equal(r.operatingEbitdaProxy,-5);assert.equal(r.longTermDebtToOperatingEbitda,null);
});
