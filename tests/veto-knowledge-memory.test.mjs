import test from "node:test";
import assert from "node:assert/strict";
import {compareKnowledgeMemory} from "../src/domain/veto-knowledge-memory.ts";
import {buildFinancialKnowledge} from "../src/domain/veto-financial-knowledge.ts";
const end=Date.parse("2026-12-01T12:00:00Z"),t1=end+60000,t2=end+120000,id="spot:binance_us:BTCUSDT";
function input(cutoff,receipt="a",value=100,available=end+1000,metric="CRYPTO_CLOSE"){
 const evidenceId=receipt.repeat(64);
 return {selector:{instrumentId:id,metric,unit:metric==="CRYPTO_CLOSE"?"USDT":"PERCENT",period:{kind:"CLOSED_BAR",endMs:end,hours:1}},
 context:{version:"financial-context-v1",cutoffMs:cutoff,authorizesTrade:false,dataState:"OBSERVED",instrument:{id,kind:"crypto_spot",symbol:"BTC",currency:"USDT",venue:"Binance.US Spot"},observation:{instrumentId:id,source:"binance_us_spot_klines",evidenceId,observedMs:end,availableMs:available,interval:"1h",observationKind:"CLOSED_BAR"}},
 evidence:{crypto:{version:"crypto-research-v1",state:"OBSERVED",instrumentId:id,receiptId:evidenceId,cutoffMs:cutoff,authorizesTrade:false,snapshot:{close:value,return1h:1,return24h:-2,observedMs:end}}}};
}
const archive=(cutoff,inputs,h)=>({artifactId:h.repeat(64),completedMs:cutoff+1000,snapshot:buildFinancialKnowledge(cutoff,inputs)});
const before=archive(t1,[input(t1)],"c");
test("sequential verified samples distinguish unchanged, recapture and revised value",()=>{
 for(const [receipt,value,available,state,delta] of [["a",100,end+1000,"UNCHANGED",null],["b",100,end+2000,"RECEIPT_CHANGED",null],["b",110,end+2000,"VALUE_CHANGED",10]]){
  const r=compareKnowledgeMemory(before,archive(t2,[input(t2,receipt,value,available)],"d"));assert.equal(r.state,"COMPARED");assert.equal(r.rows[0].state,state);assert.equal(r.rows[0].delta,delta);
  assert.equal(r.predictiveSkill,null);assert.equal(r.authorizesTrade,false);
 }
});
test("missing sample is not deletion; new metric is not a prediction",()=>{
 const r=compareKnowledgeMemory(before,archive(t2,[input(t2,"b",100,end+2000,"CRYPTO_RETURN_1H")],"d"));
 assert.equal(r.rows.find(x=>x.state==="NOT_IN_CURRENT_SAMPLE").beforeValue,100);assert.equal(r.rows.find(x=>x.state==="NEWLY_OBSERVED").afterValue,1);assert.equal(r.sampleOnly,true);
});
test("conflict and unresolved revision cannot publish a delta",()=>{
 const r=compareKnowledgeMemory(before,archive(t2,[input(t2,"a",110)],"d"));assert.equal(r.rows[0].state,"IDENTITY_CONFLICT");assert.equal(r.rows[0].beforeValue,null);assert.equal(r.rows[0].delta,null);
 const q=compareKnowledgeMemory(before,archive(t2,[input(t2),input(t2,"b",110,end+2000)],"d"));assert.equal(q.rows[0].state,"UNRESOLVED");assert.equal(q.rows[0].afterValue,null);
});
test("reject overlapping archive chronology, future and malformed facts",()=>{
 const after=archive(t2,[input(t2)],"d");
 assert.equal(compareKnowledgeMemory({...before,completedMs:t2+1},after).reason,"NON_SEQUENTIAL_ARCHIVES");
 assert.equal(compareKnowledgeMemory(before,{...after,artifactId:before.artifactId}).reason,"NON_SEQUENTIAL_ARCHIVES");
 assert.equal(compareKnowledgeMemory(after,before).reason,"NON_SEQUENTIAL_ARCHIVES");
 const entry=after.snapshot.entries[0],fact=entry.versions[0];
 for(const change of [{availableMs:t2+1},{revisionKey:"wrong"},{value:NaN}]){
  const broken={...after,snapshot:{...after.snapshot,entries:[{...entry,versions:[{...fact,...change}]}]}};
  assert.equal(compareKnowledgeMemory(before,broken).reason,"INVALID_ARCHIVE");
 }
});

test("archive admission rejects impossible values and incompatible source or bar chronology",()=>{
 const after=archive(t2,[input(t2,"b",110,t1+2000)],"d");
 const entry=after.snapshot.entries[0],fact=entry.versions[0];
 for(const change of [{value:0},{value:-1},{source:"other_venue"},{observedMs:end-3600000}]){
  const broken={...after,snapshot:{...after.snapshot,entries:[{...entry,versions:[{...fact,...change}]}]}};
  assert.equal(compareKnowledgeMemory(before,broken).reason,"INVALID_ARCHIVE");
 }
 const returns=archive(t2,[input(t2,"b",110,t1+2000,"CRYPTO_RETURN_1H")],"d");
 const e=returns.snapshot.entries[0],f=e.versions[0];
 const broken={...returns,snapshot:{...returns.snapshot,entries:[{...e,versions:[{...f,value:-100}]}]}};
 assert.equal(compareKnowledgeMemory(before,broken).reason,"INVALID_ARCHIVE");
});
test("archive admission validates filing metric unit, fiscal period and accession",()=>{
 const instrumentId="equity:XNAS:NVDA", metric="SEC_REVENUE", unit="USD";
 const period={kind:"FILING",frequency:"ANNUAL",start:"2025-01-01",end:"2025-12-31",accession:"0001045810-26-000001"};
 const make=(p=period,metricName=metric,u=unit)=>{
  const key=JSON.stringify([instrumentId,metricName,u,p.kind,p.frequency,p.start,p.end]);
  const receiptId="b".repeat(64);
  const revisionKey=JSON.stringify([key,p.accession,receiptId]);
  const fact={key,revisionKey,instrumentId,metric:metricName,unit:u,period:p,value:120,receiptId,source:"SEC_EDGAR",observedMs:end,availableMs:end+1000};
  return {...archive(t2,[],"d"),snapshot:{...archive(t2,[],"d").snapshot,state:"READY",entries:[{key,state:"OBSERVED",selectedRevisionKey:revisionKey,versions:[fact]}]}};
 };
 assert.equal(compareKnowledgeMemory(before,make()).state,"COMPARED");
 for(const invalid of [make({...period,end:"2025-02-30"}),make({...period,accession:"unknown"}),make(period,"SEC_REVENUE","PERCENT"),make(period,"PRICE_PREDICTION")]){
  assert.equal(compareKnowledgeMemory(before,invalid).reason,"INVALID_ARCHIVE");
 }
});
