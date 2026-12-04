import test from "node:test";
import assert from "node:assert/strict";
import {reviseFinancialBelief} from "../src/domain/veto-belief-revision.ts";
import {buildFinancialKnowledge} from "../src/domain/veto-financial-knowledge.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),t1=end+60000,t2=end+120000,id="spot:binance_us:BTCUSDT";
const p={instrumentId:id,metric:"CRYPTO_CLOSE",unit:"USDT",period:{kind:"CLOSED_BAR",endMs:end,hours:1},operator:"GT",value:105};
function input(cutoff,letter,value,available){
 const receipt=letter.repeat(64);
 return {selector:p,context:{version:"financial-context-v1",cutoffMs:cutoff,authorizesTrade:false,dataState:"OBSERVED",instrument:{id,kind:"crypto_spot",symbol:"BTC",currency:"USDT",venue:"Binance.US Spot"},observation:{instrumentId:id,source:"binance_us_spot_klines",evidenceId:receipt,observedMs:end,availableMs:available,interval:"1h",observationKind:"CLOSED_BAR"}},
 evidence:{crypto:{version:"crypto-research-v1",state:"OBSERVED",instrumentId:id,receiptId:receipt,cutoffMs:cutoff,authorizesTrade:false,snapshot:{close:value,return1h:1,return24h:2,observedMs:end}}}};
}
const archive=(cutoff,inputs,h)=>({artifactId:h.repeat(64),completedMs:cutoff+1000,snapshot:buildFinancialKnowledge(cutoff,inputs)});
const before=archive(t1,[input(t1,"a",100,end+1000)],"c");
test("new evidence revises fixed proposition with both verdicts and receipts",()=>{
 const r=reviseFinancialBelief(p,before,archive(t2,[input(t2,"b",110,t1+2000)],"d"));
 assert.equal(r.state,"REVISED");assert.equal(r.beforeVerdict,"CONTRADICTED");assert.equal(r.afterVerdict,"SUPPORTED");
 assert.equal(r.beforeReceipt,"a".repeat(64));assert.equal(r.afterReceipt,"b".repeat(64));assert.equal(r.beforeArtifactId,before.artifactId);
 assert.equal(r.sampleRelative,true);assert.equal(r.probability,null);assert.equal(r.authorizesTrade,false);
});
test("unchanged verdict is distinct from changed numeric value",()=>{
 const r=reviseFinancialBelief(p,before,archive(t2,[input(t2,"b",101,t1+2000)],"d"));
 assert.equal(r.state,"UNCHANGED");assert.equal(r.reason,"VALUE_CHANGED");assert.equal(r.afterVerdict,"CONTRADICTED");
});
test("old newly selected evidence cannot revise; missing and conflicts require review",()=>{
 const old=reviseFinancialBelief(p,before,archive(t2,[input(t2,"b",110,end+2000)],"d"));
 assert.equal(old.state,"REVIEW_REQUIRED");assert.equal(old.reason,"NO_NEW_EVIDENCE");assert.equal(old.afterVerdict,null);
 const missing=reviseFinancialBelief(p,before,archive(t2,[],"d"));
 assert.equal(missing.state,"REVIEW_REQUIRED");assert.equal(missing.beforeVerdict,"CONTRADICTED");assert.equal(missing.afterVerdict,null);
 for(const inputs of [[input(t2,"a",110,end+1000)],[input(t2,"a",100,end+1000),input(t2,"b",110,t1+2000)]]){
  const r=reviseFinancialBelief(p,before,archive(t2,inputs,"d"));assert.equal(r.state,"REVIEW_REQUIRED");assert.equal(r.afterVerdict,null);
 }
});
test("newly established verdict needs newly available evidence and correct period",()=>{
 const empty=archive(t1,[],"c"),after=archive(t2,[input(t2,"b",110,t1+2000)],"d");
 assert.equal(reviseFinancialBelief(p,empty,after).state,"ESTABLISHED");
 assert.equal(reviseFinancialBelief({...p,unit:"USD"},before,after).reason,"INVALID_PROPOSITION");
 assert.equal(reviseFinancialBelief({...p,period:{...p.period,endMs:end-3600000}},before,after).reason,"NO_MATCHING_FACT");
 assert.equal(reviseFinancialBelief(p,after,before).reason,"NON_SEQUENTIAL_ARCHIVES");
});
