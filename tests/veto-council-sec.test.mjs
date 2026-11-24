import test from "node:test";
import assert from "node:assert/strict";
import {councilSecReceipts} from "../src/domain/veto-council-sec.ts";
const now=Date.parse("2026-11-24T00:00:00Z");
const result={ok:true,retrievedAt:now,issuer:{symbol:"AAPL",cik:320193},statements:[{start:"2025-01-01",end:"2025-12-31",filed:"2026-02-01",filingUrl:"https://www.sec.gov/Archives/edgar/data/320193/123/report.htm",values:{revenue:100,operatingIncome:25},freeCashFlow:10}]};
test("project annual figures with same filing provenance",()=>{
  const rows=councilSecReceipts(result,"AAPL",now);
  assert.deepEqual(rows.map(r=>r.value),[100,25,10]);
  assert.ok(rows.every(r=>r.status==="OBSERVED"&&r.period==="2025-12-31"));
});
test("reject issuer mismatch and future filing",()=>{
  assert.ok(councilSecReceipts(result,"MSFT",now).every(r=>r.status==="UNAVAILABLE"));
  const invalid=structuredClone(result);invalid.statements[0].filed="2027-01-01";
  assert.ok(councilSecReceipts(invalid,"AAPL",now).every(r=>r.status==="UNAVAILABLE"));
});
test("missing margin remains unavailable; invalid filing host rejected",()=>{
  const missing=structuredClone(result);missing.statements[0].freeCashFlow=null;
  assert.equal(councilSecReceipts(missing,"AAPL",now)[2].status,"UNAVAILABLE");
  missing.statements[0].filingUrl="https://www.sec.gov.evil.test/Archives/edgar/data/320193/123";
  assert.ok(councilSecReceipts(missing,"AAPL",now).every(r=>r.status==="UNAVAILABLE"));
});
test("cached SEC results preserve retrieval clock, not projection time",()=>{
  const retrievedAt=now-1800000;
  const r=councilSecReceipts({...result,retrievedAt},"AAPL",now);
  assert.ok(r.every(x=>x.status==="OBSERVED"&&x.retrievedAt===new Date(retrievedAt).toISOString()));
  for(const invalid of [now+1,now-3600001,undefined])assert.ok(councilSecReceipts({...result,retrievedAt:invalid},"AAPL",now).every(x=>x.status==="UNAVAILABLE"));
});
