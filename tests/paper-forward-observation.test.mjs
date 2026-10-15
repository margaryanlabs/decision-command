import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {parsePaperForwardStatus,forwardMilestones} from "../src/domain/paper-forward-observation.ts";

const id="00000000-0000-4000-8000-000000000042";
const other="00000000-0000-4000-8000-000000000043";
const receipt={
 status:"OBSERVING",run_id:id,study_id:"00000000-0000-4000-8000-000000000201",
 symbol:"BTC",strategy:"MOMENTUM",protocol:"OBSERVATION_ONLY_V1",
 locked_at:"2026-10-15T02:01:09.000Z",
 begins_at:"2026-10-15T02:02:00.000Z",
 expires_at:"2026-10-29T02:02:00.000Z",
 observed_marks:13,expected_minutes:14,
 post_lock_paired_closes:0,post_lock_orphan_closes:0,
 unique_close_days:0,paired_net_pnl_usd:0,required_closes:30,
 parameter_drift_now:false,ever_parameter_drift:false,
 first_parameter_drift_at:null,first_parameter_drift_reason:null,
 independently_validated:false,real_trading_authority:false,
 scope:"FORWARD_WINDOW_PAPER_ONLY",
};
receipt.days=Array.from({length:14},(_,i)=>({
 day_index:i,start_at:new Date(Date.parse(receipt.begins_at)+i*86_400_000).toISOString(),
 expected_minutes:i===0?14:0,marks:i===0?13:0,buys:0,closes:0,
}));
test("only same-owner run receipt and limited known statuses are eligible for UI",()=>{
 assert.deepEqual(parsePaperForwardStatus(receipt,id),receipt);
 assert.equal(parsePaperForwardStatus(receipt,other),null);
 assert.deepEqual(parsePaperForwardStatus({run_id:id,status:"NOT_REGISTERED"},id),
  {run_id:id,status:"NOT_REGISTERED"});
 assert.equal(parsePaperForwardStatus({...receipt,status:"APPROVED"},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,status:"NOT_REGISTERED"},id),null);
});
test("reject tampered authority, unexpected timestamps, impossible future event counts",()=>{
 assert.equal(parsePaperForwardStatus({...receipt,independently_validated:true},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,real_trading_authority:true},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,scope:"LIVE_TRADING"},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,locked_at:receipt.begins_at},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,observed_marks:-1},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,expected_minutes:3.5},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,required_closes:500},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,ever_parameter_drift:"false"},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,first_parameter_drift_at:receipt.locked_at},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,days:[]},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,days:[...receipt.days.slice(0,1),...receipt.days.slice(0,13)]},id),null);
 assert.equal(parsePaperForwardStatus({...receipt,days:receipt.days.map((d,i)=>i===0?{...d,marks:1430}:d)},id),null);
});
test("forward observation milestone does not confuse target with certification",()=>{
 const r=forwardMilestones(receipt);
 assert.ok(r.observedCoveragePct>90&&r.observedCoveragePct<100);
 assert.equal(r.closedProgressPct,0);
 assert.equal(r.evidenceReady,false);
 assert.equal(r.noFutureAuthority,true);
 const mature={...receipt,status:"WINDOW_FINISHED",observed_marks:20140,
 expected_minutes:20160,post_lock_paired_closes:31,unique_close_days:8,
 days:receipt.days.map(d=>({...d,expected_minutes:1440,marks:d.day_index===13?1420:1440}))};
 const got=parsePaperForwardStatus(mature,id);
 assert.ok(got);
 assert.equal(forwardMilestones(got).closedProgressPct,100);
 assert.equal(forwardMilestones(got).evidenceReady,true);
 assert.equal(forwardMilestones({...got,parameter_drift_now:true}).evidenceReady,false);
 assert.equal(forwardMilestones({...got,ever_parameter_drift:true,
  first_parameter_drift_at:got.locked_at,first_parameter_drift_reason:"STOP_CHANGED"}).evidenceReady,false);
 assert.equal(forwardMilestones({...got,post_lock_orphan_closes:1}).evidenceReady,false);
});
test("server migration must freeze server time and owner-scoped future observations",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261015010000_paper_forward_observation.sql",import.meta.url),"utf8");
 assert.match(sql,/alter table veto\.paper_forward_studies enable row level security/);
 assert.match(sql,/revoke all on veto\.paper_forward_studies from public,anon,authenticated/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/owner_user_id=v_owner/);
 assert.match(sql,/date_trunc\('minute',v_now\)\+interval '1 minute'/);
 assert.match(sql,/on conflict \(run_id\) do nothing/);
 assert.match(sql,/where f\.run_id=p_run_id and f\.slot>=v_lock\.begins_at/);
 assert.match(sql,/real_trading_authority',false/);
 assert.doesNotMatch(sql,/grant (insert|update|delete) on veto\.paper_forward_studies/i);
});
test("study panel must never create exchange orders or silently lock a paper run",()=>{
 const src=readFileSync(new URL("../src/components/agent/paper-forward-study-panel.tsx",import.meta.url),"utf8");
 const research=readFileSync(new URL("../src/components/agent/paper-research-lab.tsx",import.meta.url),"utf8");
 assert.match(src,/window\.confirm/);
 assert.match(src,/p_run_id:runId/);
 assert.match(src,/veto_paper_forward_status/);
 assert.match(src,/veto_paper_forward_lock/);
 assert.match(research,/PaperForwardStudyPanel runId=\{main\.runId\}/);
 assert.doesNotMatch(src,/createOrder\(|\.insert\(|\.update\(|\.upsert\(/);
});

test("study audit migration keeps run settings immutable for research and daily bins honest",()=>{
 const sql=readFileSync(new URL("../supabase/migrations/20261015023000_paper_forward_drift_timeline.sql",import.meta.url),"utf8");
 assert.match(sql,/first_param_drift_at is null/);
 assert.match(sql,/after update of symbol,strategy,initial_usd,stop_trigger_usd,target_trigger_usd,status/);
 assert.match(sql,/first_param_drift_reason/);
 assert.match(sql,/parameter_drift_now',v_live_drift/);
 assert.match(sql,/ever_parameter_drift',v_drift/);
 assert.match(sql,/from generate_series\(0,13\)/);
 assert.match(sql,/v_lock.begins_at/);
 assert.match(sql,/extract\(epoch from/);
 assert.match(sql,/scope','FORWARD_WINDOW_PAPER_ONLY/);
 assert.doesNotMatch(sql,/update veto\.paper_lab_runs/);
});
test("paper forward timeline displays 14 observed daily source buckets and irrevocable change warnings",()=>{
 const ui=readFileSync(new URL("../src/components/agent/paper-forward-study-panel.tsx",import.meta.url),"utf8");
 assert.match(ui,/14-day source evidence timeline/);
 assert.match(ui,/data\.days/);
 assert.match(ui,/data\.ever_parameter_drift===true/);
 assert.match(ui,/first_parameter_drift_reason/);
 assert.doesNotMatch(ui,/createOrder\(|\.insert\(|\.update\(/);
});
