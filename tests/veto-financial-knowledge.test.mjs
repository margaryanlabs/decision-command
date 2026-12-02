import test from "node:test";
import assert from "node:assert/strict";
import {buildFinancialKnowledge} from "../src/domain/veto-financial-knowledge.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),cutoff=end+60000,receipt="a".repeat(64),id="spot:binance_us:BTCUSDT";
const context={version:"financial-context-v1",cutoffMs:cutoff,authorizesTrade:false,dataState:"OBSERVED",instrument:{id,kind:"crypto_spot",symbol:"BTC",currency:"USDT",venue:"Binance.US Spot"},observation:{instrumentId:id,source:"binance_us_spot_klines",evidenceId:receipt,observedMs:end,availableMs:end+1000,interval:"1h",observationKind:"CLOSED_BAR"}};
const crypto={version:"crypto-research-v1",state:"OBSERVED",instrumentId:id,receiptId:receipt,cutoffMs:cutoff,authorizesTrade:false,snapshot:{close:100,return1h:1,return24h:-2,observedMs:end}};
const input={selector:{instrumentId:id,metric:"CRYPTO_CLOSE",unit:"USDT",period:{kind:"CLOSED_BAR",endMs:end,hours:1}},context,evidence:{crypto}};
test("knowledge derives actual values from verifier, ignores supplied claims and deduplicates",()=>{
 const extra={...input,selector:{...input.selector,value:999,operator:"GT",period:{...input.selector.period,private:"secret"}},private:"secret"};
 const r=buildFinancialKnowledge(cutoff,[input,extra]);assert.equal(r.state,"READY");assert.equal(r.entries.length,1);
 const e=r.entries[0];assert.equal(e.versions.length,1);assert.equal(e.versions[0].value,100);assert.equal(e.versions[0].receiptId,receipt);
 assert.equal(e.selectedRevisionKey,e.versions[0].revisionKey);assert.equal(JSON.stringify(r).includes("secret"),false);assert.equal(r.authorizesTrade,false);
});
test("same revision conflicting values quarantined, no winner",()=>{
 const other={...input,evidence:{crypto:{...crypto,snapshot:{...crypto.snapshot,close:110}}}};
 const r=buildFinancialKnowledge(cutoff,[input,other]);assert.equal(r.state,"PARTIAL");assert.equal(r.conflicts,1);assert.equal(r.entries[0].state,"CONFLICT");
 assert.equal(r.entries[0].selectedRevisionKey,null);assert.equal(r.entries[0].versions.length,0);
});
test("multiple receipts retained without claiming latest capture is truth",()=>{
 const b="b".repeat(64),other={...input,context:{...context,observation:{...context.observation,evidenceId:b,availableMs:end+2000}},evidence:{crypto:{...crypto,receiptId:b,snapshot:{...crypto.snapshot,close:110}}}};
 const r=buildFinancialKnowledge(cutoff,[other,input]);assert.equal(r.multipleRevisions,1);assert.equal(r.entries[0].state,"MULTIPLE_REVISIONS");assert.equal(r.entries[0].selectedRevisionKey,null);
 assert.deepEqual(r.entries[0].versions.map(v=>v.value),[100,110]);assert.deepEqual(r,buildFinancialKnowledge(cutoff,[input,other]));
});
test("future, wrong units and stale evidence cannot enter knowledge",()=>{
 const inputs=[{...input,selector:{...input.selector,unit:"USD"}},{...input,context:{...context,dataState:"STALE"}},{...input,context:{...context,observation:{...context.observation,availableMs:cutoff+1}}}];
 const r=buildFinancialKnowledge(cutoff,inputs);assert.equal(r.state,"UNAVAILABLE");assert.equal(r.rejected,3);assert.equal(r.entries.length,0);
});
const eqId="equity:XNAS:NVDA",eqContext={...context,instrument:{id:eqId,kind:"equity",symbol:"NVDA",currency:"USD"},observation:{...context.observation,instrumentId:eqId,source:"SEC_EDGAR",observationKind:"FILING",interval:null}};
const row={start:"2025-01-01",end:"2025-12-31",filed:"2026-02-20",accession:"0001045810-26-000001",values:{revenue:120}};
const eq=(r)=>({selector:{instrumentId:eqId,metric:"SEC_REVENUE",unit:"USD",period:{kind:"FILING",frequency:"ANNUAL",start:r.start,end:r.end,accession:r.accession}},context:eqContext,evidence:{equity:{version:"equity-research-v1",state:"OBSERVED",instrumentId:eqId,receiptId:receipt,cutoffMs:cutoff,authorizesTrade:false,annual:[r],quarters:[]}}});
test("amended filing accession is a separate revision of the same fiscal fact",()=>{
 const r=buildFinancialKnowledge(cutoff,[eq(row),eq({...row,accession:"0001045810-26-000002",values:{revenue:125}})]);
 assert.equal(r.entries.length,1);assert.equal(r.entries[0].versions.length,2);assert.equal(r.entries[0].selectedRevisionKey,null);assert.equal(r.multipleRevisions,1);
});
