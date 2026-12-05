import test from "node:test";
import assert from "node:assert/strict";
import {verifyFinancialClaim} from "../src/domain/veto-claim-verification.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),cutoffMs=end+60000,receiptId="a".repeat(64),instrumentId="equity:XNAS:NVDA";
const ctx={version:"financial-context-v1",cutoffMs,authorizesTrade:false,dataState:"OBSERVED",instrument:{id:instrumentId,kind:"equity",symbol:"NVDA",currency:"USD"},observation:{instrumentId,source:"SEC_EDGAR",evidenceId:receiptId,observedMs:end,availableMs:end+1000,interval:null,observationKind:"FILING"}};
const row={start:"2025-01-01",end:"2025-12-31",filed:"2026-02-20",accession:"0001045810-26-000001",values:{revenue:120,netIncome:0,dilutedEps:null}};
const equity={version:"equity-research-v1",state:"OBSERVED",instrumentId,receiptId,cutoffMs,authorizesTrade:false,annual:[row],quarters:[]};
const claim={instrumentId,cutoffMs,metric:"SEC_REVENUE",unit:"USD",period:{kind:"FILING",frequency:"ANNUAL",start:row.start,end:row.end,accession:row.accession},operator:"EQ",value:120};
function verify(annual){return verifyFinancialClaim(claim,ctx,{equity:{...equity,annual}})}
function withheld(r){assert.equal(r.status,"UNVERIFIABLE");assert.equal(r.observedValue,null);assert.equal(r.receiptId,null);assert.equal(r.authorizesTrade,false)}
test("malformed filing inventory fails closed rather than ignoring ambiguous rows",()=>{
 for(const bad of [null,undefined,{},[],42,{...row,start:"invalid"}])withheld(verify([row,bad]));
 const sparse=[row];sparse.length=2;withheld(verify(sparse));
});
test("missing and malformed values containers cannot throw or establish a claim",()=>{
 for(const values of [null,undefined,[],42,"120",{}])withheld(verify([{...row,values}]));
});
test("valid exact match, contradictory claim, zero and null metrics retain meaning",()=>{
 assert.equal(verify([row]).status,"SUPPORTED");
 assert.equal(verifyFinancialClaim({...claim,value:121},ctx,{equity}).status,"CONTRADICTED");
 assert.equal(verifyFinancialClaim({...claim,metric:"SEC_NET_INCOME",value:0},ctx,{equity}).status,"SUPPORTED");
 withheld(verifyFinancialClaim({...claim,metric:"SEC_DILUTED_EPS",unit:"USD_PER_SHARE"},ctx,{equity}));
 withheld(verify([row,row]));
});
test("filing frequency must match the SEC adapter duration bounds",()=>{
 const quarter={...row,start:"2025-10-01"};
 const q={...claim,period:{...claim.period,start:quarter.start}};
 withheld(verifyFinancialClaim(q,ctx,{equity:{...equity,annual:[quarter]}}));
 withheld(verifyFinancialClaim({...claim,period:{...claim.period,frequency:"QUARTER"}},ctx,{equity:{...equity,quarters:[row]}}));
 assert.equal(verifyFinancialClaim({...q,period:{...q.period,frequency:"QUARTER"}},ctx,{equity:{...equity,quarters:[quarter]}}).status,"SUPPORTED");
});
test("wrong-duration unrelated filing invalidates the selected inventory",()=>{
 withheld(verify([row,{...row,start:"2025-10-01",accession:"0001045810-26-000002"}]));
});
test("non-filing interval cannot establish an SEC claim",()=>{
 withheld(verifyFinancialClaim(claim,{...ctx,observation:{...ctx.observation,interval:"1h"}},{equity}));
});
