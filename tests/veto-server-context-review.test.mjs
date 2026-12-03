import assert from "node:assert/strict";
import test from "node:test";
import {parseServerContextReviewRequest,buildServerContextReview,parseServerContextReview} from "../src/domain/veto-ai-chart-integration.ts";
const anchor=1800000000000,now=anchor+60000;
const scope={version:"chart-intelligence-v1",request_id:"12345678-1234-4123-8123-123456789abc",venue:"hyperliquid",market_type:"perp",instrument:"BTC",base:"BTC",quote:"USD",timeframe:"1h",anchor_close_ms:anchor,replay:false,intent:"REFERENCE"};
const input={...scope,consent_to_reference:true};
const {version,request_id,replay,...requested_scope}=scope;
const receipt={version,request_id,status:"REFERENCE_ONLY",as_of_ms:now,decision:"WAIT",grants_execution_authority:false,can_create_watch:false,can_overlay:false,requested_scope,
 evidence:{scope:{instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},id:"a".repeat(64),artifact_id:"b".repeat(64),observed_ms:anchor,available_ms:anchor+1},
 reference:{alignment:"ALIGNED",return_1h_pct:1,return_24h_pct:2}};
const eye={version:"eye-world-context-v1",scope:"OFFICIAL_PUBLICATION_METADATA_ONLY",state:"SOURCE_BACKED",causalAttribution:false,authorizesTrade:false,
 world:{version:"financial-world-v1",cutoffMs:now,causalAttribution:false,authorizesTrade:false,publications:[{sourceTimeMs:anchor,availableMs:anchor+1}]}};
test("server bridge admission strips consent and rejects untrusted local values",()=>{
 assert.deepEqual(parseServerContextReviewRequest(input,now),scope);
 for(const change of [{consent_to_reference:false},{replay:true},{intent:"EXACT"},{base:"ETH"},{quote:"USDT"},{instrument:"ETH"},{venue:"binance_us"},{timeframe:["1h"]},{anchor_close_ms:now+1},{anchor_close_ms:now-9*86400000},{request_id:"bad"},{objects:[]},{owner:"forged"}])
  assert.equal(parseServerContextReviewRequest({...input,...change},now),null);
 assert.equal(parseServerContextReviewRequest(input,NaN),null);
});
test("review uses authenticated reference scope and preserves unavailable MA",()=>{
 const r=buildServerContextReview({...receipt,private_payload:"do not echo"},scope,null,now);
 assert.ok(r);assert.equal(r.server_review.status,"PARTIAL");
 assert.equal(r.server_review.officialEyeCount,null);assert.equal(r.private_payload,undefined);
 assert.equal(r.server_review.chartEvidence,"NOT_TRANSMITTED");
 assert.deepEqual(parseServerContextReview(r.server_review),r.server_review);
 for(const change of [{status:"EXACT_CONTEXT"},{request_id:"other"},{as_of_ms:now+1},{grants_execution_authority:true},{evidence:{...receipt.evidence,scope:{...receipt.evidence.scope,instrument:"ETHUSDT"}}},{evidence:{...receipt.evidence,available_ms:now+1}}])
  assert.equal(buildServerContextReview({...receipt,...change},scope,eye,now),null);
 assert.equal(buildServerContextReview(receipt,scope,eye,anchor+7200000),null);
});
test("official publication coverage is current reference only; stale and future EYE are withheld",()=>{
 const r=buildServerContextReview(receipt,scope,eye,now);
 assert.equal(r.server_review.status,"REFERENCE_COVERAGE");assert.equal(r.server_review.officialEyeCount,1);
 assert.equal(r.server_review.historicalJoin,false);assert.equal(r.server_review.causalAttribution,false);assert.equal(r.server_review.authorizesTrade,false);
 for(const changed of [{...eye,state:"UNAVAILABLE"},{...eye,world:{...eye.world,cutoffMs:now-120001}},{...eye,world:{...eye.world,publications:[{sourceTimeMs:now,availableMs:now+1}]}},{...eye,authorizesTrade:true}]){
  assert.equal(buildServerContextReview(receipt,scope,changed,now).server_review.officialEyeCount,null);
 }
 for(const change of [{authorizesTrade:true},{historicalJoin:true},{officialEyeCount:0},{eyeRelation:"UNAVAILABLE"},{private:"bad"}])
  assert.equal(parseServerContextReview({...r.server_review,...change}),null);
});
