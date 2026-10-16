import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {governedPaperStatus,parseGovernedPaperProof} from "../src/domain/governed-paper-evidence.ts";

const sql=readFileSync(new URL("../supabase/migrations/20261016145500_governed_paper_observatory.sql",import.meta.url),"utf8");
const route=readFileSync(new URL("../src/routes/_shell.paper-trading.tsx",import.meta.url),"utf8");
const desk=readFileSync(new URL("../src/components/agent/governed-paper-desk.tsx",import.meta.url),"utf8");
const at="2026-10-16T10:00:00.000Z";
const portfolio={
 id:"p1",name:"Private virtual",status:"ACTIVE",initial_usd:1000,cash_usd:1000,
 realized_pnl_usd:0,fees_usd:0,funding_usd:0,source_class:"PAPER_SIMULATED",
 capital_authority:"PAPER_ONLY",updated_at:at,
 grants_execution_authority:false,observed_equity_eligible:false
};
const snapshot=(o={})=>({
 protocol:"GOVERNED_PAPER_OBSERVATORY_V1",status:"GOVERNED_OBSERVING",
 fresh:true,last_cycle_at:at,portfolio,execution_parity_verified:false,
 live_execution_authority:false,cycles:[{id:"c1",symbol:"BTC",direction:"SHORT",
 mode:"ALGORITHMIC_PAPER",final_state:"WAIT",created_at:at,
 admission_event_ts:at,reasons:["TRADE_ADMISSION:WAIT"],data_gaps:[],
 selected_strategy_id:null,orchestrator_version:"veto"}],
 intents:[],fills:[],positions:[],...o
});
test("fresh WAIT never promoted into READY or executable",()=>{
 const p=parseGovernedPaperProof(snapshot());
 assert.ok(p);
 const status=governedPaperStatus(p,Date.parse(at)+20000);
 assert.equal(status.fresh,true);
 assert.equal(status.label,"WAIT / NO TRADE");
 assert.equal(status.executable,false);
});
test("stale governor remains fail-closed even when server claims fresh",()=>{
 const p=parseGovernedPaperProof(snapshot());
 assert.ok(p);
 const status=governedPaperStatus(p,Date.parse(at)+3600000);
 assert.equal(status.label,"GOVERNOR_STALE");
 assert.equal(status.fresh,false);
});
test("cross-source and authority-bearing payloads fail closed",()=>{
 for(const bad of [
  snapshot({live_execution_authority:true}),snapshot({execution_parity_verified:true}),
  snapshot({portfolio:{...portfolio,source_class:"REAL_CAPITAL"}}),
  snapshot({portfolio:{...portfolio,grants_execution_authority:true}}),
  snapshot({portfolio:{...portfolio,capital_authority:"LIVE"}}),
  snapshot({portfolio:{...portfolio,observed_equity_eligible:true}}),
  snapshot({fresh:true,last_cycle_at:null}),
  snapshot({cycles:[{symbol:"BTC",final_state:"READY"}]}),
  snapshot({fills:Array.from({length:26},()=>({}))}),
 ])assert.equal(parseGovernedPaperProof(bad),null);
});
test("no active owner portfolio is not represented as a zero-profit trial",()=>{
 const p=parseGovernedPaperProof(snapshot({status:"NO_ACTIVE_PORTFOLIO",
  portfolio:null,fresh:false,last_cycle_at:null,cycles:[]}));
 assert.ok(p);assert.equal(governedPaperStatus(p,Date.parse(at)).hasPortfolio,false);
 assert.equal(parseGovernedPaperProof(snapshot({status:"NO_ACTIVE_PORTFOLIO",portfolio:null})),null);
});
test("RPC is read-only, owner-bound and uses the true governed intent lineage",()=>{
 assert.match(sql,/owned\.owner_user_id=v_uid/);
 assert.match(sql,/where x\.paper_portfolio_id=p\.paper_portfolio_id\s+and x\.user_id=v_uid/);
 assert.match(sql,/join veto\.paper_execution_intents i on i\.intent_id=x\.intent_id/);
 assert.match(sql,/i\.user_id=v_uid and i\.mode='PAPER'/);
 assert.match(sql,/i\.gate_decision='ACCEPT'/);
 assert.match(sql,/revoke all on function public\.veto_governed_paper_observatory/);
 assert.match(sql,/grant execute on function public\.veto_governed_paper_observatory\(\)\s+to authenticated/);
 assert.doesNotMatch(sql,/\b(insert|update|delete|truncate|create table|alter table)\s+veto\./i);
 assert.match(route,/GovernedPaperDesk/);
 assert.match(desk,/FAIL-CLOSED/);
 assert.doesNotMatch(desk,/submitOrder|executeLiveTrade|sendOrder/);
});
