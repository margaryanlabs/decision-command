import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {H021_ID,validateH021Protocol,parseH021Receipt,projectH021,serializeH021} from "../src/domain/research-h021-prospective-ledger.ts";
const NOW=Date.parse("2026-10-11T18:00:00Z");
const REG=Date.parse("2026-10-10T18:00:00Z");
const FIRST=REG+120000;
const first=new Date(FIRST).toISOString();
const controls={
 event_source:"public.veto_live_decision_history",
 event_kind:"DECISION_CHANGED",
 universe:["BTC","ETH","SOL"],directions:["WAIT_TO_VETO","VETO_TO_WAIT"],
 capture:"ALL_MATCHING_NEW_EVENTS_NOT_SAMPLED",
 min_age_before_db_receipt_seconds:15,max_db_receipt_lag_seconds:120,
 max_observation_to_publication_seconds:120,first_eligible_delay_seconds:120,
 external_market_capture:false,statistically_validated:false,source_attested:false,
 live_trading_enabled:false,paper_trading_enabled:false,
};
function protocol(patch={}){
 return{protocol_id:H021_ID,registered_at:new Date(REG).toISOString(),
  first_eligible_created_at:first,captured_source:"VETO_PUBLIC_LEDGER_UNATTESTED",
  frozen_controls:controls,independent_market_capture:false,external_source_attested:false,
  validated_alpha:false,trading_enabled:false,...patch};
}
const UUID=(i)=>"33333333-4444-4aaa-8888-"+String(i+1).padStart(12,"0");
function receipt(i=0,patch={}){
 const pub=REG+30*60_000+i*2*3600000;
 return{proof_id:UUID(i),protocol_id:H021_ID,proof_slug:"btc-h021-pub-"+i,
  symbol:"BTC",direction:i%2?"VETO_TO_WAIT":"WAIT_TO_VETO",
  ledger_observed_at:new Date(pub-5000).toISOString(),
  ledger_created_at:new Date(pub).toISOString(),
  captured_at:new Date(pub+48000).toISOString(),
  summary_code:"MARKET_STATE_VETO",ledger_fingerprint:"a".repeat(64),
  receipt_type:"DB_CLOCK_NEW_PUBLIC_LEDGER_EVENT",
  external_market_capture:false,validated_alpha:false,trading_enabled:false,...patch};
}
test("no DB registration is not misrepresented as prospective evidence",()=>{
 const s=projectH021(null,[],NOW);
 assert.equal(s.status,"NOT_REGISTERED");assert.equal(s.registeredAt,null);
 assert.equal(s.accepted,0);assert.equal(s.validatedAlpha,false);
});
test("immutable registration needs frozen exact protocol, server registration before first observation",()=>{
 assert.deepEqual(validateH021Protocol(protocol()),{registeredAt:REG,firstEligibleAt:FIRST});
 assert.equal(validateH021Protocol(protocol({registered_at:new Date(REG+119000).toISOString()})),null);
 assert.equal(validateH021Protocol(protocol({independent_market_capture:true})),null);
 assert.equal(validateH021Protocol(protocol({frozen_controls:{...controls,directions:["WAIT_TO_VETO"]}})),null);
 assert.equal(validateH021Protocol(protocol({frozen_controls:{...controls,source_attested:true}})),null);
});
test("DB receipt accepts only genuine new first-party publisher claim after registration",()=>{
 const r=receipt();
 assert.equal(parseH021Receipt(r,FIRST,NOW)?.latencySec,48);
 const source=Date.parse(r.ledger_created_at);
 assert.equal(parseH021Receipt({...r,ledger_created_at:new Date(FIRST-3000).toISOString()},FIRST,NOW),null);
 assert.equal(parseH021Receipt({...r,captured_at:new Date(source+130000).toISOString()},FIRST,NOW),null);
 assert.equal(parseH021Receipt({...r,ledger_observed_at:new Date(source+1).toISOString()},FIRST,NOW),null);
 assert.equal(parseH021Receipt({...r,proof_slug:"../../trick"},FIRST,NOW),null);
 assert.equal(parseH021Receipt({...r,ledger_fingerprint:"not-attested"},FIRST,NOW),null);
 assert.equal(parseH021Receipt({...r,external_market_capture:true},FIRST,NOW),null);
});
test("valid receipt counts are prospective even when venue history is unavailable",()=>{
 const all=[receipt(0),receipt(1),receipt(2)];
 const p=projectH021(protocol(),all,NOW);
 assert.equal(p.status,"CAPTURING_NEW_EVENTS");
 assert.equal(p.received,3);assert.equal(p.accepted,3);assert.equal(p.rejected,0);
 assert.equal(p.externalMarketAttested,false);
 assert.equal(p.executedTrades,false);
 assert.equal(p.independentHoldout,false);
 assert.equal(p.outsideMarketHistory,0);
 assert.equal(p.cases.length,0);
});
test("post-registration future cases are selectable only when fully mature and inside 70h provider window",()=>{
 const futureNow=REG+11*3600000;
 const p=projectH021(protocol(),[receipt(0),receipt(1),receipt(2)],futureNow);
 assert.equal(p.accepted,3);
 assert.equal(p.eligibleFor60m,3);
 assert.ok(p.cases.length>=2);
 assert.equal(p.cases[0].symbol,"BTC");
 const immatureNow=REG+45*60_000;
 const early=projectH021(protocol(),[receipt(0)],immatureNow);
 assert.equal(early.eligibleFor60m,0);
 assert.equal(early.stillMaturing,1);
});
test("bad receipt or duplicate cannot manufacture a confirmed study, JSON never asserts executable edge",()=>{
 const r=receipt(0);
 const parsed=projectH021(protocol(),[r,r,{...receipt(2),summary_code:"forged"}],NOW);
 assert.equal(parsed.status,"INVALID_RECEIPTS");
 assert.equal(parsed.accepted,1);
 assert.equal(parsed.duplicates,1);
 assert.equal(parsed.rejected,1);
 const cap=serializeH021(parsed,"2026-10-11T18:00:00Z");
 assert.equal(cap.safeguards.validatedAlpha,false);
 assert.match(cap.safeguards.laterMarketJoin,/NOT captured at event time/);
});
test("SQL registration and cron are owner-only, append-only, fail-closed, no hindsight backfill",()=>{
 const sql=readFileSync("db/migrations/20261010_h021_dbclock_prospective_transition_ledger.sql","utf8");
 assert.match(sql,/create trigger h021_event_immutable/);
 assert.match(sql,/h021_event_receipt_guard/);
 assert.match(sql,/h021_capture_recent_transitions/);
 assert.match(sql,/grant select on public.veto_research_h021_events to anon,authenticated/);
 assert.match(sql,/created_at>=earliest/);
 assert.match(sql,/j.created_at>=t-interval '115 seconds'/);
 assert.match(sql,/cron.schedule/);
 assert.doesNotMatch(sql,/grant (?:insert|update|delete) on public.veto_research_h021_events to (?:anon|authenticated)/i);
 assert.doesNotMatch(sql,/submit_order|execute_trade|service_role_key/i);
});
test("UI consumes only read-only public protocol/receipts and later explicit public candle reads",()=>{
 const ui=readFileSync("src/components/research/h021-prospective-lab.tsx","utf8");
 const route=readFileSync("src/routes/history-lab.tsx","utf8");
 assert.match(ui,/usePublicEvidence<H021ProtocolRaw>/);
 assert.match(ui,/usePublicEvidence<H021ReceiptRaw>/);
 assert.match(ui,/onClick=\{loadPrices\}/);
 assert.match(route,/<H021ProspectiveLab ru=\{ru\}\/>/);
 assert.match(ui,/DB CLOCK ≠ EXCHANGE ATTESTATION/);
 assert.doesNotMatch(ui,/submitOrder|placeOrder|executeTrade|service_role|private_key/);
});
