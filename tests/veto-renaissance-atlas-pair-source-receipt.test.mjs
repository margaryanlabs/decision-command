import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {buildEyePairSourceReport} from "../src/domain/eye-pair-source-receipt.server.ts";
import {verifyEyeCrossMarketRelationship} from "../src/domain/eye-cross-market-relationship.ts";
const H=3600000,end=Math.floor(1796688000000/H)*H,cutoff=end+H-500;
const hash=s=>createHash("sha256").update(s,"utf8").digest("hex");
const rows=(symbol,scale=1)=>Array.from({length:50},(_,i)=>{const t=end-(49-i)*H,c=(100+i+(i%3)*.4)*scale;return {t,T:t+H-1,o:c,h:c,l:c,c,s:symbol,i:"1h"};});
const left={symbol:"BTC",text:JSON.stringify(rows("BTC")),receivedAt:cutoff+200},right={symbol:"ETH",text:JSON.stringify(rows("ETH",2)),receivedAt:cutoff+800};
const make=(a=left,b=right)=>buildEyePairSourceReport("BTC","ETH",cutoff,a,b);
test("shared pre-request cutoff excludes candle closing during acquisition",()=>{
 const v=make(),r=v.sourceReceipt;
 assert.equal(v.observedAt,right.receivedAt);assert.equal(v.lastAlignedCloseAt,end-1);assert.equal(r.cutoff,cutoff);assert.equal(r.pairedReturns,48);assert.equal(r.base.decodedTextSha256,hash(left.text));assert.equal(r.peer.decodedTextSha256,hash(right.text));
 const {sourceReceipt,...result}=v;assert.equal(r.resultSha256,hash(JSON.stringify(result)));const {receiptSha256,...body}=r;assert.equal(receiptSha256,hash(JSON.stringify(body)));assert.equal(r.rightsStatus,"UNREVIEWED");assert.equal(r.providerAttested,false);assert.equal(verifyEyeCrossMarketRelationship(v,"BTC","ETH",v.observedAt),v);
});
test("reject wrong symbols, intervals, malformed inputs and invalid receipt clocks",()=>{
 for(const a of [{...left,symbol:"ETH"},{...left,receivedAt:cutoff-1},{...left,receivedAt:cutoff+6501},{...left,text:"bad"},{...left,text:JSON.stringify(rows("ETH"))},{...left,text:JSON.stringify(rows("BTC").map(v=>({...v,i:"5m"})))}])assert.equal(make(a),null);
});
test("metadata rejects inconsistent constituent clocks, pair identity, coverage and asserted rights",()=>{
 const v=make(),r=v.sourceReceipt;
 for(const patch of [{cutoff:end-1},{pairedReturns:49},{rightsStatus:"APPROVED"},{providerAttested:true},{base:{...r.base,symbol:"ETH"}},{peer:{...r.peer,receivedAt:cutoff}},{resultSha256:"bad"}])assert.equal(verifyEyeCrossMarketRelationship({...v,sourceReceipt:{...r,...patch}},"BTC","ETH",v.observedAt),null);
 const {sourceReceipt,...legacy}=v;assert.equal(verifyEyeCrossMarketRelationship(legacy,"BTC","ETH",v.observedAt),legacy);
});
