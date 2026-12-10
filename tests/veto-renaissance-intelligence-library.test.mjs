import test from "node:test";
import assert from "node:assert/strict";
import {selectLibraryReceipts as select,libraryReceiptExport as exportIndex} from "../src/domain/veto-intelligence-library.ts";
import {reviewProspectiveDecisionMemory as review} from "../src/domain/veto-decision-memory-review.ts";
const id=n=>`12345678-1234-1234-1234-${String(n).padStart(12,"0")}`;
const receipt=(n,symbol,kind)=>({
 receipt_id:id(n),symbol,timeframe:"1h",recorded_at:`2026-12-0${n+1}T00:01:00Z`,
 observed_close_at:`2026-12-0${n+1}T00:00:00Z`,observed_price:100,
 receipt_sha256:"a".repeat(64),hypotheses:[{direction:"bullish",secret:"not exported"}],
 outcomes:kind?[{receipt_id:id(n),direction:"bullish",result:kind,evaluated_through:`2026-12-0${n+1}T12:00:00Z`,recorded_at:`2026-12-0${n+1}T13:00:00Z`,private:"not exported"}]:[],
 owner_id:"not exported",private_note:"not exported"
});
const data=[receipt(1,"BTC",null),receipt(2,"ETH","TRIGGERED"),receipt(3,"BTC","CENSORED")];
test("search and filters operate on the same capped source, newest first",()=>{
 assert.deepEqual(select(data,"btc","ALL").map(x=>x.receipt_id),[id(3),id(1)]);
 assert.deepEqual(select(data,"btc bullish","PENDING").map(x=>x.receipt_id),[id(1)]);
 assert.deepEqual(select(data,"","ASSESSED").map(x=>x.receipt_id),[id(2)]);
 assert.deepEqual(select(data,"","CENSORED").map(x=>x.receipt_id),[id(3)]);
 assert.deepEqual(select(data,"missing","ALL"),[]);
});
test("malformed, duplicate, coerced, or uncapped archive fails closed",()=>{
 for(const v of [null,[null],[data[0],data[0]],[{...data[0],symbol:["BTC"]}],Array(21).fill(data[0])])assert.equal(select(v,"","ALL"),null);
 assert.equal(select(data,"","INVALID"),null);
 assert.equal(select(data,"x".repeat(161),"ALL"),null);
});
test("filtered export is an explicit bounded index, not full backup or proof",()=>{
 const raw=exportIndex(data,"BTC","PENDING",Date.parse("2026-12-08T00:00:00Z"));
 const doc=JSON.parse(raw);
 assert.equal(doc.schema,"VETO_LIBRARY_RECEIPT_INDEX_V1");
 assert.equal(doc.fullHistory,false);assert.equal(doc.independentProof,false);assert.equal(doc.tradingReturnsMeasured,false);
 assert.deepEqual(doc.records.map(r=>r.receipt_id),[id(1)]);
 assert.deepEqual(doc.records[0].hypotheses,[{direction:"bullish"}]);
 assert.doesNotMatch(raw,/private_note|owner_id|secret|not exported/);
 assert.equal(exportIndex(data,"","ALL",NaN),null);
});
test("export omits arbitrary nested fields while preserving outcome provenance",()=>{
 const doc=JSON.parse(exportIndex(data,"ETH","ALL",Date.parse("2026-12-08T00:00:00Z")));
 assert.equal(doc.records[0].outcomes[0].result,"TRIGGERED");
 assert.equal(doc.records[0].outcomes[0].recorded_at,"2026-12-03T13:00:00Z");
 assert.equal(Object.hasOwn(doc.records[0].outcomes[0],"private"),false);
 assert.equal(exportIndex([null],"","ALL",Date.now()),null);
});

test("shared memory review rejects coerced symbols and duplicate UUID case aliases",()=>{
 for(const symbol of [["BTC"],{toString:()=>"BTC"},new String("BTC"),null,42]){
  const records=[{...data[0],symbol}];
  assert.equal(review(records).state,"WITHHELD");
  assert.equal(select(records,"","ALL"),null);
 }
 const first={...data[0],receipt_id:"abcdef12-1234-1234-1234-123456789012"};
 const alias={...first,receipt_id:first.receipt_id.toUpperCase()};
 assert.equal(review([first,alias]).state,"WITHHELD");
 assert.equal(select([first,alias],"","ALL"),null);
 assert.equal(exportIndex([first,alias],"","ALL",Date.now()),null);
 assert.equal(review([first]).state,"PENDING");
 assert.equal(review([alias]).state,"PENDING");
 assert.equal(select([first],"btc","ALL").length,1);
});
