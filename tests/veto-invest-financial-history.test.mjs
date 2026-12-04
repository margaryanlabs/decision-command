import test from "node:test";
import assert from "node:assert/strict";
import {financialHistory} from "../src/domain/veto-invest-financial-history.ts";
const url="https://www.sec.gov/Archives/edgar/data/320193/000032019324000001/0000320193-24-000001-index.htm";
function row(year,revenue=100,netIncome=20,freeCashFlow=12){
  return {start:year+"-01-01",end:year+"-12-31",filed:(year+1)+"-02-01",filingUrl:url,values:{revenue,netIncome},freeCashFlow};
}
test("sort annual periods and keep the latest five, without combining fiscal years",()=>{
  const r=financialHistory([2023,2020,2024,2022,2021,2025].map(y=>row(y)));
  assert.deepEqual(r.map(x=>x.end),["2021-12-31","2022-12-31","2023-12-31","2024-12-31","2025-12-31"]);
  assert.equal(r[0].netMargin,.2);
});
test("missing values remain null; preserve losses and negative free cash flow",()=>{
  const r=financialHistory([row(2024,100,-20,-15),row(2025,null,10,null)]);
  assert.equal(r[0].netMargin,-.2);assert.equal(r[0].freeCashFlow,-15);
  assert.equal(r[1].revenue,null);assert.equal(r[1].netMargin,null);assert.equal(r[1].freeCashFlow,null);
});
test("reject nonannual, duplicate, impossible and unverified periods",()=>{
  assert.deepEqual(financialHistory([row(2024),row(2024),{...row(2023),start:"2023-10-01"},{...row(2022),end:"2022-02-30"},{...row(2021),filingUrl:"https://example.com"}]),[]);
});
test("nonpositive revenue or nonfinite metrics cannot create a margin",()=>{
  const r=financialHistory([row(2024,0,20,Infinity),row(2025,-1,NaN,0)]);
  assert.equal(r[0].netMargin,null);assert.equal(r[0].freeCashFlow,null);
  assert.equal(r[1].netMargin,null);assert.equal(r[1].netIncome,null);assert.equal(r[1].freeCashFlow,0);
});
