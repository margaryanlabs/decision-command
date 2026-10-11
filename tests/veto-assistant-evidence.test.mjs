import test from "node:test";
import assert from "node:assert/strict";
import { reviewPublicVetoDecision, reviewVetoDataHealth } from "../src/domain/assistant-evidence.ts";
const at=Date.parse("2026-10-11T13:00:00Z");
const data={
 symbol:"BTC",state:"WAIT",isLive:true,updatedAt:at-1000,priceUpdatedAt:at-4000,
 price:61000,confidence:73,evidenceCoverage:82,safetyScore:44,nextTrigger:"Liquidity verified",reasonCodes:["LIQUIDITY"],
 consensusFresh:true,consensusState:"READY",disagreementScore:42,
};
test("stale VETO decision suppresses PRICE, state, direction and confident status",()=>{
 const r=reviewPublicVetoDecision({...data,updatedAt:at-90_000}, "ru",at);
 assert.equal(r.confidence,"LIMITED");
 assert.doesNotMatch(r.answer,/61,000|73%|Допуск LONG/);
 assert.match(r.answer,/устарела/);
});
test("only current, independently timestamped quote field is displayed",()=>{
 const fresh=reviewPublicVetoDecision(data,"en",at);
 assert.match(fresh.answer,/61,000/);
 assert.match(fresh.answer,/2026-10-11T12:59:59/);
 assert.equal(fresh.confidence,"MEDIUM");
 assert.match(fresh.answer,/NOT profit probability/);
 const stalePrice=reviewPublicVetoDecision({...data,priceUpdatedAt:at-30_000},"ru",at);
 assert.doesNotMatch(stalePrice.answer,/61,000/);
});
test("WAIT does not become a trade order even if source is fresh",()=>{
 const r=reviewPublicVetoDecision({...data,state:"ENTER_LONG"},"en",at);
 assert.match(r.answer,/not an order/);
 assert.match(r.answer,/not personalized BUY\/SELL/);
});
test("stale health snapshot refuses to show apparently LIVE counts as live",()=>{
 const h={readTransport:"LIVE",effectiveLive:37,totalRows:62,degradedDatasets:["history","market"],lastProjectionAt:at-60_000,runtimeStatus:"OFFLINE",runtimeReason:"HEARTBEAT_STALE"};
 const r=reviewVetoDataHealth(h,"en",at);
 assert.equal(r.confidence,"LIMITED");
 assert.match(r.answer,/LIVE source rows: unverified/);
 assert.match(r.answer,/STALE/);
 assert.match(r.answer,/history, market/);
});
test("failed REST is explicitly source unavailable, not zero healthy sources",()=>{
 const r=reviewVetoDataHealth({readTransport:"DEGRADED",effectiveLive:null,totalRows:null,degradedDatasets:[],lastProjectionAt:null,runtimeStatus:"UNVERIFIED",runtimeReason:"READ_MODEL_UNREACHABLE"},"ru",at);
 assert.match(r.answer,/недоступна/);
 assert.doesNotMatch(r.answer,/LIVE: 0/);
});
