import test from "node:test";
import assert from "node:assert/strict";
import {reviseFinancialBelief} from "../src/domain/veto-belief-revision.ts";
import {buildFinancialKnowledge} from "../src/domain/veto-financial-knowledge.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),t1=end+60000,t2=end+120000;
const period={kind:"FILING",frequency:"ANNUAL",start:"2025-01-01",end:"2025-12-31"};
const p={instrumentId:"equity:XNAS:NVDA",metric:"SEC_REVENUE",unit:"USD",period,operator:"GT",value:105};
function archive(cutoff,letter,receipt,amount,available,accession="0001045810-26-000001",fiscal=period){
 const id=p.instrumentId,evidenceId=receipt.repeat(64),selected={...p,period:{...fiscal,accession}};
 const row={start:fiscal.start,end:fiscal.end,accession,filed:"2026-02-01",values:{revenue:amount}};
 const context={version:"financial-context-v1",cutoffMs:cutoff,authorizesTrade:false,dataState:"OBSERVED",instrument:{id,kind:"equity",currency:"USD"},observation:{instrumentId:id,source:"SEC_EDGAR",evidenceId,observedMs:end,availableMs:available,interval:null,observationKind:"FILING"}};
 const equity={version:"equity-research-v1",state:"OBSERVED",instrumentId:id,receiptId:evidenceId,cutoffMs:cutoff,authorizesTrade:false,annual:fiscal.frequency==="ANNUAL"?[row]:[],quarters:fiscal.frequency==="QUARTER"?[row]:[]};
 return {artifactId:letter.repeat(64),completedMs:cutoff+1000,snapshot:buildFinancialKnowledge(cutoff,[{selector:selected,context,evidence:{equity}}])};
}
const before=archive(t1,"c","a",100,end+1000);
const after=archive(t2,"d","b",110,t1+2000);
test("invalid fiscal lengths are not classified as missing facts",()=>{
 for(const fiscal of [{...period,start:"2025-10-01"},{...period,frequency:"QUARTER"},{...period,frequency:"QUARTER",start:"2025-12-01"}]){
  const r=reviseFinancialBelief({...p,period:fiscal},before,after);
  assert.equal(r.reason,"INVALID_PROPOSITION");assert.equal(r.factKey,null);
 }
});
test("control characters are not valid knowledge instrument identifiers",()=>{
 assert.equal(reviseFinancialBelief({...p,instrumentId:"equity:XNAS:NVDA\n"},before,after).reason,"INVALID_PROPOSITION");
});
test("old selected evidence cannot silently change the numeric basis of an unchanged verdict",()=>{
 const old=archive(t2,"d","b",101,end+2000);
 const r=reviseFinancialBelief(p,before,old);
 assert.equal(r.state,"REVIEW_REQUIRED");assert.equal(r.reason,"NO_NEW_EVIDENCE");assert.equal(r.beforeVerdict,"CONTRADICTED");assert.equal(r.afterVerdict,null);
});
test("reused receipt with a different filing accession cannot change the numeric basis",()=>{
 const reused=archive(t2,"d","a",101,t1+2000,"0001045810-26-000002");
 const r=reviseFinancialBelief(p,before,reused);
 assert.equal(r.state,"REVIEW_REQUIRED");assert.equal(r.reason,"NO_NEW_EVIDENCE");assert.equal(r.afterReceipt,null);
});
test("genuine annual and quarterly changes revise the claim with both receipts",()=>{
 for(const fiscal of [period,{...period,frequency:"QUARTER",start:"2025-10-01"}]){
  const a=archive(t1,"c","a",100,end+1000,undefined,fiscal),b=archive(t2,"d","b",110,t1+2000,undefined,fiscal);
  const r=reviseFinancialBelief({...p,period:fiscal},a,b);
  assert.equal(r.state,"REVISED");assert.equal(r.beforeVerdict,"CONTRADICTED");assert.equal(r.afterVerdict,"SUPPORTED");assert.equal(r.authorizesTrade,false);
 }
});
test("new evidence changing the value but not the verdict remains unchanged",()=>{
 const r=reviseFinancialBelief(p,before,archive(t2,"d","b",101,t1+2000));
 assert.equal(r.state,"UNCHANGED");assert.equal(r.reason,"VALUE_CHANGED");assert.equal(r.afterVerdict,"CONTRADICTED");
});
