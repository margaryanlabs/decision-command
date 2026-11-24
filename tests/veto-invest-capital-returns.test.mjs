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

import {annualStatements} from "../src/domain/veto-invest-filings.ts";
test("SEC opening balance must come from the exact filing and prior day",()=>{
  const cik=320193;
  const fact=(val,over={})=>({val,start:"2025-01-01",end:"2025-12-31",filed:"2026-02-01",accn:"0000320193-26-000001",form:"10-K",...over});
  const metric=(...entries)=>({units:{USD:entries}});
  const balance=(val,end,over={})=>fact(val,{start:undefined,end,...over});
  const p={cik,facts:{"us-gaap":{
    RevenueFromContractWithCustomerExcludingAssessedTax:metric(fact(300)),
    NetIncomeLoss:metric(fact(15)),
    Assets:metric(balance(100,"2024-12-31"),balance(200,"2025-12-31"),balance(999,"2024-12-31",{accn:"0000320193-26-000002"})),
    StockholdersEquity:metric(balance(40,"2024-12-31"),balance(60,"2025-12-31")),
    LongTermDebtCurrent:metric(balance(10,"2025-12-31")),
    LongTermDebtNoncurrent:metric(balance(50,"2025-12-31")),
    OperatingIncomeLoss:metric(fact(25)),DepreciationDepletionAndAmortization:metric(fact(5)),
  }}};
  const [r]=annualStatements(p,cik,"2026-02-01");
  assert.deepEqual(r.openingBalance,{date:"2024-12-31",assets:100,equity:40});
  assert.equal(capitalReturns(r).roe,.3);assert.equal(capitalReturns(r).longTermDebtToOperatingEbitda,2);
  p.facts["us-gaap"].Assets.units.USD.push(balance(101,"2024-12-31"));
  const [conflict]=annualStatements(p,cik,"2026-02-01");
  assert.equal(capitalReturns(conflict).roa,null);
});
