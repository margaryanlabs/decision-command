import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {H024_ID,parseH024Protocol,projectH024} from "../src/domain/research-h024-public-l2.ts";
const now=Date.parse("2026-10-11T02:00:00.000Z");
const reg=Date.parse("2026-10-11T00:00:00.000Z");
const start=reg+120000;
const id="33333333-4444-4aaa-8888-000000000001";
const rules={
 assetUniverse:["BTC","ETH","SOL"],publicVenues:["BINANCE_USDM","HYPERLIQUID"],
 postEventAgeMaxSeconds:180,providerFreshnessMaxSeconds:15,maxProviderBooksPerEvent:2,
 purpose:"POST_EVENT_L2_SPREAD_OBSERVATION_ONLY",venueIndependentSignature:false,
 bidAskExecutabilityUnverified:true,fundingIncluded:false,riskOrTradeAuthority:false,
};
const p={protocol_id:H024_ID,registered_at:new Date(reg).toISOString(),
 first_eligible_created_at:new Date(start).toISOString(),frozen_rules:rules,
 independent_exchange_signature:false,executed_order:false,validated_alpha:false};
function ledger(pub=reg+3*60000){
 return{status:"CAPTURING_NEW_EVENTS",registeredAt:reg-100000,firstEligibleAt:reg-80000,
  received:1,accepted:1,rejected:0,duplicates:0,eligibleFor60m:1,stillMaturing:0,outsideMarketHistory:0,
  receipts:[{proofId:id,slug:"btc-test-proof-001",symbol:"BTC",direction:"WAIT_TO_VETO",
   observedAt:pub-2000,publishedAt:pub,capturedAt:pub+45000,reason:"MARKET_SAFETY_BLOCK",
   fingerprint:"a".repeat(64),latencySec:45}],cases:[],
  externalMarketAttested:false,executedTrades:false,independentHoldout:false,validatedAlpha:false};
}
function quote(venue="BINANCE_USDM",pub=reg+3*60000){
 const bid=100,ask=100.1;
 return{proof_id:id,protocol_id:H024_ID,venue,symbol:"BTC",
  provider_time:new Date(pub+65000).toISOString(),captured_at:new Date(pub+70000).toISOString(),
  bid_price:bid,ask_price:ask,bid_quantity:1.5,ask_quantity:2.3,
  spread_bps:10000*(ask-bid)/((ask+bid)/2),body_sha256:"f".repeat(64),
  evidence_label:"POST_EVENT_PUBLIC_BOOK_NOT_FILL",exchange_signed:false,
  executed_order:false,validated_alpha:false};
}
test("first-time registration is frozen BEFORE future pub, with unsigned & non-trading controls",()=>{
 assert.deepEqual(parseH024Protocol(p),{registeredAt:reg,firstEligibleAt:start});
 assert.equal(parseH024Protocol({...p,independent_exchange_signature:true}),null);
 assert.equal(parseH024Protocol({...p,first_eligible_created_at:new Date(start-1000).toISOString()}),null);
 assert.equal(parseH024Protocol({...p,frozen_rules:{...rules,postEventAgeMaxSeconds:3600}}),null);
});
test("one valid post-event quote is NOT event-time execution or a verified economic edge",()=>{
 const r=projectH024(p,[quote()],ledger(),now);
 assert.equal(r.status,"OBSERVED");assert.equal(r.eligibleSignals,1);
 assert.equal(r.captured,1);assert.equal(r.missing,1);
 assert.equal(r.quoteCountByVenue.BINANCE_USDM,1);
 assert.ok(r.medianSpreadBps.BINANCE_USDM>0);
 assert.equal(r.signedByExchange,false);assert.equal(r.atDecisionTime,false);
 assert.equal(r.executedTrades,false);assert.equal(r.validatedAlpha,false);
 assert.equal(r.witnesses[0].lagSeconds,70);
});
test("no new events is explicitly waiting; old H021 events are NOT relabeled as H024 outcomes",()=>{
 const x=ledger(reg+30_000),r=projectH024(p,[],x,now);
 assert.equal(r.status,"NO_NEW_FUTURE_EVENTS");assert.equal(r.eligibleSignals,0);
 assert.equal(r.captured,0);
 assert.equal(projectH024(p,[quote()],x,now).status,"BAD_RECEIPTS");
});
test("stale provider, post-publication >180s, invalid fields and duplicates fail closed",()=>{
 const altered=[
  {...quote(),provider_time:new Date(reg+3*60000-5000).toISOString()},
  {...quote(),captured_at:new Date(reg+3*60000+200000).toISOString()},
  {...quote(),exchange_signed:true},
  {...quote(),spread_bps:200},
  {...quote(),symbol:"ETH"},
  {...quote(),bid_price:-1},
 ];
 for(const row of altered){
  const r=projectH024(p,[row],ledger(),now);
  assert.equal(r.status,"BAD_RECEIPTS");assert.equal(r.captured,0);
 }
 const dupe=projectH024(p,[quote(),quote()],ledger(),now);
 assert.equal(dupe.captured,1);assert.equal(dupe.invalid,1);
});
test("RLS allows public reads only and DB guards match true source raw price before append-only insert",()=>{
 const sql=readFileSync("db/migrations/20261011_h024_post_event_public_l2.sql","utf8");
 assert.match(sql,/new.captured_at=now_db/);
 assert.match(sql,/now_db-published>interval '180 seconds'/);
 assert.match(sql,/h024_quote_guard before insert/);
 assert.match(sql,/h024_quote_immutable before update or delete/);
 assert.match(sql,/extensions.digest/);
 assert.match(sql,/grant select on public.veto_research_h024_quote to anon,authenticated/);
 assert.doesNotMatch(sql,/grant (?:insert|update|delete) on public.veto_research_h024_quote to (?:anon|authenticated)/i);
});
test("Python source collector is opt-in and bounds to allowlisted unauthenticated public quote endpoints",()=>{
 const worker=readFileSync("services/veto_intelligence/veto_intelligence/research_h024_quote_capture.py","utf8");
 const main=readFileSync("services/veto_intelligence/veto_intelligence/main.py","utf8");
 assert.match(worker,/fapi.binance.com\/fapi\/v1\/depth/);
 assert.match(worker,/api.hyperliquid.xyz\/info/);
 assert.match(worker,/MAX_PROOF_AGE_SECONDS=180/);
 assert.match(worker,/H024_PROVIDER_CLOCK_NOT_FRESH/);
 assert.match(main,/VETO_RESEARCH_H024_QUOTE_ENABLED/);
 assert.doesNotMatch(worker,/private_key|submit_order|placeOrder|executeTrade|api_secret/i);
});
test("public UI shows unsigned status and no invented venue fills",()=>{
 const ui=readFileSync("src/components/research/h024-quote-witness-panel.tsx","utf8");
 const h021=readFileSync("src/components/research/h021-prospective-lab.tsx","utf8");
 assert.match(h021,/<H024QuoteWitnessPanel ru=\{ru\} h021=\{report\}\/>/);
 assert.match(ui,/AFTER publication/i);
 assert.match(ui,/NO ORDERS/);
 assert.doesNotMatch(ui,/placeOrder|executeTrade|service_role|private_key/);
});
