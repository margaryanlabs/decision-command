import test from "node:test";
import assert from "node:assert/strict";
import {compareKnowledgeMemory} from "../src/domain/veto-knowledge-memory.ts";

const end=Date.parse("2026-12-01T12:00:00Z"), t1=end+60000, t2=end+120000;
const annual={kind:"FILING",frequency:"ANNUAL",start:"2025-01-01",end:"2025-12-31",accession:"0001045810-26-000001"};
function entry(period=annual,value=120,receipt="a"){
 const instrumentId="equity:XNAS:NVDA",metric="SEC_REVENUE",unit="USD";
 const key=JSON.stringify([instrumentId,metric,unit,period.kind,period.frequency,period.start,period.end]);
 const receiptId=receipt.repeat(64),revisionKey=JSON.stringify([key,period.accession,receiptId]);
 const fact={key,revisionKey,instrumentId,metric,unit,period,value,receiptId,source:"SEC_EDGAR",observedMs:end,availableMs:end+1000};
 return {key,state:"OBSERVED",selectedRevisionKey:revisionKey,versions:[fact]};
}
function archive(cutoff,h,entries){return {artifactId:h.repeat(64),completedMs:cutoff+1000,snapshot:{version:"financial-knowledge-v1",cutoffMs:cutoff,state:"READY",entries,rejected:0,conflicts:0,multipleRevisions:0,authorizesTrade:false}};}
const before=archive(t1,"c",[entry()]);
function rejected(e){const result=compareKnowledgeMemory(before,archive(t2,"d",[e]));assert.equal(result.reason,"INVALID_ARCHIVE");assert.deepEqual(result.rows,[]);assert.equal(result.authorizesTrade,false);}
test("archive rejects filing frequency inconsistent with fiscal duration",()=>{
 rejected(entry({...annual,start:"2025-10-01"}));
 rejected(entry({...annual,frequency:"QUARTER"}));
 const result=compareKnowledgeMemory(before,archive(t2,"d",[entry({...annual,frequency:"QUARTER",start:"2025-10-01"})]));
 assert.equal(result.state,"COMPARED");
});
test("archive rejects a fiscal end not yet complete at capture",()=>{
 rejected(entry({...annual,start:"2026-01-01",end:"2026-12-31"}));
});
test("sparse revisions cannot masquerade as multiple evidence versions",()=>{
 const e=entry();e.state="MULTIPLE_REVISIONS";e.selectedRevisionKey=null;e.versions.length=2;
 rejected(e);
});
test("valid annual revisions preserve exact delta and withhold conflicting identity",()=>{
 const changed=compareKnowledgeMemory(before,archive(t2,"d",[entry(annual,135,"b")]));
 assert.equal(changed.rows[0].state,"VALUE_CHANGED");assert.equal(changed.rows[0].delta,15);
 const conflict=compareKnowledgeMemory(before,archive(t2,"d",[entry(annual,135)]));
 assert.equal(conflict.rows[0].state,"IDENTITY_CONFLICT");assert.equal(conflict.rows[0].afterValue,null);assert.equal(conflict.rows[0].delta,null);
});
