import test from "node:test";
import assert from "node:assert/strict";
import {researchEarnings} from "../src/domain/veto-earnings-research.ts";
const id="equity:XNAS:NVDA",cutoffMs=Date.parse("2026-12-01T12:00:00Z"),receiptId="a".repeat(64);
const context={version:"financial-context-v1",instrument:{id,kind:"equity",currency:"USD"},cutoffMs,dataState:"OBSERVED",authorizesTrade:false,observation:{instrumentId:id,source:"SEC_EDGAR",observationKind:"FILING",evidenceId:receiptId,availableMs:cutoffMs-60000}};
const report={start:"2026-07-01",end:"2026-09-30",filed:"2026-11-10",accession:"0001045810-26-000001",filingUrl:"fixture",values:{revenue:120,netIncome:20,dilutedEps:2},ratios:{operatingMargin:.2},comparableRevenue:{end:"2025-09-30",change:.2}};
const prior={...report,start:"2025-07-01",end:"2025-09-30",values:{revenue:100,netIncome:-5,dilutedEps:1},comparableRevenue:null};
const equity={version:"equity-research-v1",state:"OBSERVED",instrumentId:id,cutoffMs,receiptId,authorizesTrade:false,annual:[],quarters:[report,prior]};
test("same filing actuals and growth; negative prior income has no misleading percentage",()=>{
 const r=researchEarnings(context,equity);assert.equal(r.state,"OBSERVED");
 const q=r.quarters[0];assert.equal(q.revenueUsd,120);assert.equal(q.revenueYoy,.2);
 assert.equal(q.netIncomeYoy.absolute,25);assert.equal(q.netIncomeYoy.relative,null);
 assert.equal(q.epsYoy.relative,1);assert.equal(q.comparisonBasis,"SAME_FILING");
 assert.equal(r.consensus.epsSurprise,null);assert.equal(r.consensus.state,"UNAVAILABLE");assert.equal(r.authorizesTrade,false);
});
test("no cross-filing EPS comparison or invented missing data",()=>{
 const r=researchEarnings(context,{...equity,quarters:[{...report,values:{...report.values,dilutedEps:null},comparableRevenue:null},{...prior,accession:"different"}]});
 assert.equal(r.quarters[0].dilutedEpsUsd,null);assert.equal(r.quarters[0].epsYoy,null);assert.equal(r.quarters[0].netIncomeYoy,null);
 assert.equal(r.quarters[0].revenueYoy,null);assert.equal(r.quarters[0].comparisonBasis,"UNAVAILABLE");
});
test("future dates, wrong duration and missing receipt are unavailable",()=>{
 for(const row of [{...report,filed:"2026-12-01"},{...report,start:"2026-01-01"},{...report,start:"2026-07-99"}])
  assert.equal(researchEarnings(context,{...equity,quarters:[row]}).reason,"NO_QUARTERS");
 assert.equal(researchEarnings(context,{...equity,quarters:[report,report]}).reason,"UNVERIFIED_REPORT");
 assert.equal(researchEarnings(context,{...equity,receiptId:"b".repeat(64)}).reason,"UNVERIFIED_REPORT");
 assert.equal(researchEarnings({...context,dataState:"STALE"},equity).reason,"UNVERIFIED_REPORT");
 assert.equal(researchEarnings({...context,instrument:{...context.instrument,kind:"etf"}},equity).reason,"INVALID_SCOPE");
});
