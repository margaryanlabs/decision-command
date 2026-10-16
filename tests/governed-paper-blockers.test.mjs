import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseGovernedBlockers,evaluatePaperBlockerFreshness,paperBlockerCopy}
 from "../src/domain/governed-paper-blocker-diagnostics.ts";

const sql=readFileSync(new URL("../supabase/migrations/20261016163000_governed_paper_blockers_epoch_proof.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/agent/governed-paper-diagnostics.tsx",import.meta.url),"utf8");
const at="2026-10-16T12:00:00.000Z";
const base={
 protocol:"GOVERNED_PAPER_BLOCKERS_V1",
 observed_at:at,status:"GOVERNOR_STALE",
 global_blocker:"PAPER_GOVERNOR_STALE",
 paper_binding_active:true,binding_issue:"ACTIVE",mode:"ALGORITHMIC_PAPER",kill_switch:false,
 last_governed_cycle_at:"2026-10-12T13:50:05Z",
 allocation_count:0,route_count:0,execution_authority:false,
 live_execution_authority:false,
 assets:[{
  symbol:"BTC",direction:"long",admission_action:"WAIT",
  candidate_action:"ENTER_LONG",admission_at:at,
  admission_expires_at:"2026-10-16T12:00:15.000Z",
  net_edge_bps:-8.2,required_edge_bps:6.1,
  hard_vetoes:[],review_reasons:["EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE"],
  governor_state:"WAIT",governor_at:"2026-10-12T13:50:05Z",
  allocation_state:null,allocation_at:null,route_state:null,route_at:null,
  blocker:"TRADE_ADMISSION_WAIT"
 }]
};
test("reported latest candidate is NOT a permission to execute",()=>{
 const proof=parseGovernedBlockers(base);
 assert.ok(proof);
 assert.equal(proof.assets[0]?.admission_action,"WAIT");
 assert.equal(proof.assets[0]?.candidate_action,"ENTER_LONG");
 assert.equal(proof.execution_authority,false);
 assert.equal(evaluatePaperBlockerFreshness(proof,Date.parse(at)+30000),true);
 assert.match(paperBlockerCopy(proof.assets[0].blocker,true),/WAIT/);
});
test("old reset portfolio never silently inherits bound capital authority",()=>{
 const proof=parseGovernedBlockers({...base,binding_issue:"STALE_PORTFOLIO_EPOCH",
   paper_binding_active:false,global_blocker:"PAPER_PORTFOLIO_NOT_BOUND"});
 assert.ok(proof);
 assert.equal(proof.paper_binding_active,false);
 assert.match(paperBlockerCopy(proof.binding_issue,true),/привязк/i);
});
test("stale or future response never counted as fresh readback",()=>{
 const v=parseGovernedBlockers(base);
 assert.ok(v);
 assert.equal(evaluatePaperBlockerFreshness(v,Date.parse(at)+200000),false);
 assert.equal(evaluatePaperBlockerFreshness(v,Date.parse(at)-6000),false);
});
test("dangerous or foreign-shaped RPC evidence is discarded",()=>{
 const changes=[
  {...base,live_execution_authority:true},
  {...base,execution_authority:true},
  {...base,protocol:"OTHER"},
  {...base,status:"READY_TO_TRADE"},
  {...base,assets:[{...base.assets[0],blocker:"BUY_NOW"}]},
  {...base,assets:[{...base.assets[0],review_reasons:[3]}]},
  {...base,assets:Array.from({length:25},()=>base.assets[0])},
  {...base,allocation_count:-1},
  {...base,last_governed_cycle_at:"bad"},
 ];
 for(const changed of changes)assert.equal(parseGovernedBlockers(changed),null);
});
test("account with no active portfolio cannot display another user's assets",()=>{
 const proof=parseGovernedBlockers({
   ...base,status:"NO_ACTIVE_PORTFOLIO",global_blocker:"NO_ACTIVE_PORTFOLIO",
   paper_binding_active:false,binding_issue:"NO_ACTIVE_PORTFOLIO",last_governed_cycle_at:null,
   mode:null,kill_switch:null,assets:[],allocation_count:0,route_count:0
 });
 assert.ok(proof);
 assert.equal(parseGovernedBlockers({...proof,assets:base.assets}),null);
});
test("owner filter, protected price/admission lineage, and no writing authority",()=>{
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/p\.owner_user_id=v_uid/);
 assert.match(sql,/b\.owner_user_id=v_uid/);
 assert.match(sql,/STALE_PORTFOLIO_EPOCH/);
 assert.match(sql,/upper\(coalesce\(c\.direction,''\)\)=upper\(a\.direction\)/);
 assert.match(sql,/ca\.input_snapshot->'admission'->>'action'/);
 assert.match(sql,/ca\.paper_portfolio_id=v_portfolio_id/);
 assert.match(sql,/ep\.paper_portfolio_id=v_portfolio_id/);
 assert.match(sql,/ca\.source_admission_event_ts=a\.event_ts/);
 assert.match(sql,/ep\.source_admission_event_ts=a\.event_ts/);
 assert.match(sql,/when coalesce\(a\.action,'WAIT'\) not in \('ENTER_LONG','ENTER_SHORT'\)/);
 assert.match(sql,/execution_authority',false/);
 assert.match(sql,/live_execution_authority',false/);
 assert.match(sql,/revoke all on function public\.veto_governed_paper_blocker_diagnostics/);
 assert.match(sql,/grant execute on function public\.veto_governed_paper_blocker_diagnostics\(\)\s+to authenticated/);
 assert.doesNotMatch(sql,/\b(insert\s+into|update\s+veto\.|delete\s+from|truncate\s+table)\b/i);
 assert.match(ui,/NO TRADE AUTHORITY/);
 assert.doesNotMatch(ui,/executeOrder|submitOrder|placeOrder/);
});
