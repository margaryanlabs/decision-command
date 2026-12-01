import test from "node:test";
import assert from "node:assert/strict";
import {researchFund} from "../src/domain/veto-fund-research.ts";
const id="etf:XNAS:QQQ",cutoffMs=Date.parse("2026-12-01T12:00:00Z"),observedMs=cutoffMs-86400000,availableMs=cutoffMs-60000,receiptId="a".repeat(64),source="FUND_ARCHIVE";
const context={version:"financial-context-v1",instrument:{id,kind:"etf"},cutoffMs,dataState:"OBSERVED",authorizesTrade:false,observation:{instrumentId:id,source,observationKind:"FILING",evidenceId:receiptId,observedMs,availableMs}};
const e={instrumentId:id,receiptId,source,observedMs,availableMs,coverage:"FULL",basis:"NET_ASSETS_LONG_ONLY",expenseRatio:.002,
 holdings:[{id:"a",weight:.5,sector:"Tech"},{id:"b",weight:.3,sector:"Tech"},{id:"cash",weight:.2,sector:null}]};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
test("full direct holdings concentration with cash explicitly unclassified",()=>{
 const r=researchFund(context,e);assert.equal(r.state,"OBSERVED");near(r.coveredWeight,1);near(r.topTenWeight,1);
 near(r.directHoldingHhi,.38);near(r.effectiveHoldings,1/.38);near(r.sectorWeights[0].weight,.8);
 near(r.unclassifiedWeight,.2);assert.equal(r.expenseRatio,.002);assert.equal(r.authorizesTrade,false);
});
test("partial weights are not renormalized or presented as complete concentration",()=>{
 const r=researchFund(context,{...e,coverage:"PARTIAL",holdings:e.holdings.slice(0,1),expenseRatio:null});
 assert.equal(r.state,"PARTIAL");near(r.coveredWeight,.5);near(r.unreportedWeight,.5);
 near(r.sectorWeights[0].weight,.5);assert.equal(r.topTenWeight,null);assert.equal(r.directHoldingHhi,null);assert.equal(r.effectiveHoldings,null);assert.equal(r.expenseRatio,null);
});
test("invalid sums, duplicate identities, short weights and unsupported basis fail closed",()=>{
 for(const bad of [{holdings:e.holdings.slice(0,1)},{holdings:[...e.holdings,e.holdings[0]]},{holdings:[{id:"a",weight:-.1,sector:null}]},{basis:"GROSS_EXPOSURE"},{expenseRatio:NaN},{coverage:"PARTIAL"},{holdings:[{id:"a",weight:1.1,sector:null}]}])
 assert.equal(researchFund(context,{...e,...bad}).reason,"INVALID_HOLDINGS");
});
test("wrong instrument, unavailable or future evidence cannot yield holdings",()=>{
 assert.equal(researchFund({...context,instrument:{id,kind:"exchange_traded_product"}},e).reason,"INVALID_SCOPE");
 assert.equal(researchFund(context,null).reason,"MISSING_EVIDENCE");
 for(const bad of [{instrumentId:"other"},{receiptId:"b".repeat(64)},{source:"OTHER"},{availableMs:cutoffMs+1}])
 assert.equal(researchFund(context,{...e,...bad}).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchFund({...context,dataState:"STALE"},e).reason,"UNVERIFIED_RECEIPT");
});
