import test from "node:test";
import assert from "node:assert/strict";
import {compareKnowledgeMemory} from "../src/domain/veto-knowledge-memory.ts";
const end=Date.parse("2026-12-01T12:00:00Z"), t1=end+60000,t2=end+120000;
const instrumentId="spot:binance_us:BTCUSDT",metric="CRYPTO_CLOSE",unit="USDT";
const period={kind:"CLOSED_BAR",endMs:end,hours:1};
const key=JSON.stringify([instrumentId,metric,unit,period.kind,end,1]);
function fact(letter="a",value=100){
 const receiptId=letter.repeat(64),revisionKey=JSON.stringify([key,null,receiptId]);
 return {key,revisionKey,instrumentId,metric,unit,period,value,receiptId,source:"binance_us_spot_klines",observedMs:end,availableMs:end+1000};
}
const observed=()=>({key,state:"OBSERVED",versions:[fact()],selectedRevisionKey:fact().revisionKey});
const archive=(cutoff,letter,patch={})=>({artifactId:letter.repeat(64),completedMs:cutoff+1000,snapshot:{version:"financial-knowledge-v1",cutoffMs:cutoff,state:"READY",entries:[observed()],rejected:0,conflicts:0,multipleRevisions:0,authorizesTrade:false,...patch}});
const before=archive(t1,"c");
function reject(patch){const r=compareKnowledgeMemory(before,archive(t2,"d",patch));assert.equal(r.reason,"INVALID_ARCHIVE");assert.deepEqual(r.rows,[]);}
test("archive cannot contradict its own summary state",()=>{
 for(const patch of [{state:"UNAVAILABLE"},{state:"PARTIAL"},{state:"UNKNOWN"},{entries:[]}])reject(patch);
});
test("archive counters must agree with entries",()=>{
 for(const patch of [{conflicts:1},{multipleRevisions:1},{conflicts:false},{multipleRevisions:"0"}])reject(patch);
});
test("rejected input count must be bounded and consistent with producer capacity",()=>{
 for(const rejected of [-1,1.5,NaN,"1",1024,1025])reject({rejected,state:"PARTIAL"});
});
test("unresolved revision or conflict cannot be disguised as a ready snapshot",()=>{
 for(const e of [{key,state:"MULTIPLE_REVISIONS",versions:[fact(),fact("b",110)],selectedRevisionKey:null},{key,state:"CONFLICT",versions:[],selectedRevisionKey:null}])reject({entries:[e]});
});
test("valid empty, partial and conflict snapshots retain their existing meaning",()=>{
 const empty=compareKnowledgeMemory(before,archive(t2,"d",{entries:[],state:"UNAVAILABLE"}));
 assert.equal(empty.rows[0].state,"NOT_IN_CURRENT_SAMPLE");
 const partial=compareKnowledgeMemory(before,archive(t2,"d",{state:"PARTIAL",rejected:1}));
 assert.equal(partial.rows[0].state,"UNCHANGED");
 const conflict=compareKnowledgeMemory(before,archive(t2,"d",{state:"PARTIAL",conflicts:1,entries:[{key,state:"CONFLICT",versions:[],selectedRevisionKey:null}]}));
 assert.equal(conflict.rows[0].state,"UNRESOLVED");assert.equal(conflict.rows[0].afterValue,null);
 const revisions=compareKnowledgeMemory(before,archive(t2,"d",{state:"PARTIAL",multipleRevisions:1,entries:[{key,state:"MULTIPLE_REVISIONS",versions:[fact(),fact("b",110)],selectedRevisionKey:null}]}));
 assert.equal(revisions.rows[0].state,"UNRESOLVED");
});
