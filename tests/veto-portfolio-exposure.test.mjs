import test from "node:test";
import assert from "node:assert/strict";
import {portfolioExposure} from "../src/domain/veto-portfolio-exposure.ts";
const rows=[{instrumentId:"A",kind:"equity",sector:"Technology",baseUsd:300,proposedUsd:200},{instrumentId:"B",kind:"depositary_receipt",sector:"Semiconductors",baseUsd:200,proposedUsd:300},{instrumentId:"C",kind:"etf",sector:"Equities",baseUsd:400,proposedUsd:300}];
const cash={baseUsd:100,proposedUsd:200};
test("technology combines software and semiconductor issuers without attributing ETF holdings",()=>{
 const r=portfolioExposure(rows,cash);assert.deepEqual(r.totals,{base:1000,proposed:1000});
 const tech=r.sectors.find(g=>g.id==="technology");assert.equal(tech.basePct,50);assert.equal(tech.proposedPct,50);
 const fund=r.sectors.find(g=>g.id==="fund_unresolved");assert.equal(fund.basePct,40);assert.equal(fund.proposedPct,30);
 assert.deepEqual(r.coveragePct,{base:60,proposed:70});assert.equal(r.authorizesTrade,false);
});
test("both breakdowns reconcile to NAV without double counting cash",()=>{
 const r=portfolioExposure(rows,cash);for(const groups of [r.kinds,r.sectors]){assert.equal(groups.reduce((n,g)=>n+g.basePct,0),100);assert.equal(groups.reduce((n,g)=>n+g.proposedPct,0),100);}
 assert.equal(r.kinds.find(g=>g.id==="cash").proposedPct,20);
});
test("ETPs and unknown direct sectors remain unresolved, including prototype keys",()=>{
 const r=portfolioExposure([{instrumentId:"O",kind:"exchange_traded_product",sector:"Energy",baseUsd:50,proposedUsd:50},{instrumentId:"U",kind:"equity",sector:"toString",baseUsd:50,proposedUsd:50}],{baseUsd:0,proposedUsd:0});
 assert.equal(r.coveragePct.proposed,0);assert.ok(r.sectors.some(g=>g.id==="fund_unresolved"));assert.ok(r.sectors.some(g=>g.id==="unknown_direct"));
});
test("cash-only allocations and changing capital have their own denominators",()=>{
 const r=portfolioExposure([],{baseUsd:100,proposedUsd:200});assert.equal(r.kinds[0].basePct,100);assert.equal(r.sectors[0].proposedPct,100);
});
test("invalid positions, duplicate IDs and missing NAV fail closed",()=>{
 for(const r of [[rows[0],rows[0]],[{...rows[0],baseUsd:-1}],[{...rows[0],proposedUsd:NaN}]])assert.equal(portfolioExposure(r,cash),null);
 assert.equal(portfolioExposure([],{baseUsd:0,proposedUsd:100}),null);assert.equal(portfolioExposure(rows,{baseUsd:Infinity,proposedUsd:100}),null);
});
