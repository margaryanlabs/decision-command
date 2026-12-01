import test from "node:test";
import assert from "node:assert/strict";
import {ASSETS} from "../src/domain/asset-catalog.ts";
import {researchInstrument} from "../src/domain/veto-global-instrument-registry.ts";
import {projectFinancialContext} from "../src/domain/veto-financial-context.ts";
import {researchEquity} from "../src/domain/veto-equity-research.ts";
const cutoff=Date.parse("2026-03-02T18:00:00Z"), availableMs=Date.parse("2026-03-02T12:00:00Z"), receiptId="a".repeat(64);
const instrument=researchInstrument(ASSETS.NVDA);
const context=projectFinancialContext(instrument,cutoff,{instrumentId:instrument.id,source:"SEC_EDGAR",evidenceId:receiptId,observedMs:availableMs,availableMs,interval:null,observationKind:"FILING"},{source:"SEC_EDGAR",allowed:true,maxAgeMs:86400000});
const fact=(val,extra={})=>({start:"2025-01-01",end:"2025-12-31",filed:"2026-02-20",accn:"0001045810-26-000001",form:"10-K",val,...extra});
const units=(...rows)=>({units:{USD:rows}});
const payload={cik:1045810,facts:{"us-gaap":{
 RevenueFromContractWithCustomerExcludingAssessedTax:units(fact(100),fact(999,{filed:"2026-03-02",accn:"0001045810-26-000002",form:"10-K/A"})),
 OperatingIncomeLoss:units(fact(25)),NetIncomeLoss:units(fact(20)),NetCashProvidedByUsedInOperatingActivities:units(fact(30)),PaymentsToAcquirePropertyPlantAndEquipment:units(fact(5))
}}};
const evidence={instrumentId:instrument.id,symbol:instrument.symbol,cik:1045810,payload,receiptId,availableMs};
test("uses existing SEC statements and ratios; excludes same-day amendment",()=>{
 const r=researchEquity(context,evidence);
 assert.equal(r.state,"OBSERVED");assert.equal(r.annual.length,1);
 assert.equal(r.annual[0].values.revenue,100);assert.equal(r.annual[0].freeCashFlow,25);
 assert.equal(r.annual[0].ratios.operatingMargin,.25);
 assert.equal(r.annual[0].ratios.grossMargin,null);
 assert.equal(r.authorizesTrade,false);
});
test("rejects cross issuer, wrong receipt, and non equity scope",()=>{
 for(const e of [{...evidence,instrumentId:"other"},{...evidence,symbol:"AAPL"}])assert.equal(researchEquity(context,e).reason,"IDENTITY_MISMATCH");
 for(const e of [{...evidence,receiptId:"b".repeat(64)},{...evidence,availableMs:availableMs-1}])assert.equal(researchEquity(context,e).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchEquity({...context,instrument:{...context.instrument,kind:"etf"}},evidence).reason,"INVALID_SCOPE");
 assert.equal(researchEquity(context,{...evidence,payload:{...payload,cik:320193}}).reason,"INVALID_FILINGS");
});
test("missing or future evidence never produces financial facts",()=>{
 assert.equal(researchEquity(context,null).reason,"MISSING_EVIDENCE");
 assert.equal(researchEquity({...context,dataState:"STALE"},evidence).annual.length,0);
 const later=cutoff+1;
 const future={...context,observation:{...context.observation,availableMs:later}};
 assert.equal(researchEquity(future,{...evidence,availableMs:later}).reason,"AFTER_CUTOFF");
 assert.equal(researchEquity(context,{...evidence,payload:{cik:1045810,facts:{"us-gaap":{}}}}).reason,"NO_ANNUAL_REPORT");
});

test("quarter-only SEC archive remains usable without manufacturing annual statements",()=>{
 const q=fact(120,{start:"2025-10-01",end:"2025-12-31",filed:"2026-02-20",form:"10-Q"});
 const prior={...q,start:"2024-10-01",end:"2024-12-31",val:100};
 const quarterly={cik:1045810,facts:{"us-gaap":{
  RevenueFromContractWithCustomerExcludingAssessedTax:units(q,prior)
 }}};
 const r=researchEquity(context,{...evidence,payload:quarterly});
 assert.equal(r.state,"OBSERVED");assert.equal(r.annual.length,0);assert.equal(r.quarters.length,2);
 assert.ok(Math.abs(r.quarters[0].comparableRevenue.change-.2)<1e-12);
 assert.equal(r.quarters[0].comparableRevenue.end,"2024-12-31");
});
