import test from "node:test";
import assert from "node:assert/strict";
import {parsePersonalReviewRequest,personalMemoryProjection,decodePersonalReview} from "../src/domain/veto-pcc-personal-review.ts";
const now=Date.now();
const row=(symbol="BTC")=>({receipt_id:"11111111-1111-4111-8111-111111111111",receipt_sha256:"a".repeat(64),symbol,timeframe:"1h",recorded_at:new Date(now-1000).toISOString(),observed_close_at:new Date(now-2000).toISOString(),observed_price:100,hypotheses:[{direction:"bullish"}],outcomes:[]});
test("explicit consent and exact scope",()=>{
 assert.ok(parsePersonalReviewRequest({symbol:"BTCUSDT",locale:"ru",consent:true}));
 for(const x of [{symbol:"BTCUSDT",locale:"ru",consent:false},{symbol:"BTCUSDT",locale:"ru",consent:true,ownerId:"foreign"},{symbol:"DOGE",locale:"ru",consent:true}])assert.equal(parsePersonalReviewRequest(x),null);
});
test("bounded scope excludes identifiers and future records",()=>{
 const p=personalMemoryProjection([row()],"BTCUSDT",now);assert.equal(p.receipts,1);assert.equal(p.pending,1);assert.equal(p.fullHistory,false);assert.doesNotMatch(JSON.stringify(p),/11111111|observed_price/);
 assert.equal(personalMemoryProjection([row("ETH")],"BTCUSDT",now).receipts,0);
 assert.equal(personalMemoryProjection([{...row(),recorded_at:new Date(now+1).toISOString()}],"BTCUSDT",now),null);
 assert.equal(personalMemoryProjection([row(),row()],"BTCUSDT",now),null);
});
test("reply is scoped, ephemeral, without external planner or execution",()=>{
 const memory=personalMemoryProjection([row()],"BTCUSDT",now);
 const market={version:"contextual-agent-v1",mode:"RULE_BASED",answer:"WAIT",evidence:[{tool:"market",payload:{state:"UNAVAILABLE"}},{tool:"challenge",payload:{state:"UNAVAILABLE"}}],llm_calls_attempted:0,decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED"};
 const payload={version:"pcc-personal-review-v1",stored:false,grants_execution_authority:false,memory,market};
 assert.ok(decodePersonalReview(payload,"BTCUSDT"));
 assert.equal(decodePersonalReview(payload,"ETHUSDT"),null);
 assert.equal(decodePersonalReview({...payload,stored:true},"BTCUSDT"),null);
 assert.equal(decodePersonalReview({...payload,market:{...market,llm_calls_attempted:1}},"BTCUSDT"),null);
 assert.equal(decodePersonalReview({...payload,memory:{...memory,pending:9}},"BTCUSDT"),null);
});
