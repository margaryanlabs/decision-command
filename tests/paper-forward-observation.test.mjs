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
 parameter_drift_now:false,
 independently_validated:false,real_trading_authority:false,
 scope:"FORWARD_WINDOW_PAPER_ONLY",
};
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
});
test("forward observation milestone does not confuse target with certification",()=>{
 const r=forwardMilestones(receipt);
 assert.ok(r.observedCoveragePct>90&&r.observedCoveragePct<100);
 assert.equal(r.closedProgressPct,0);
 assert.equal(r.evidenceReady,false);
 assert.equal(r.noFutureAuthority,true);
 const mature={...receipt,status:"WINDOW_FINISHED",observed_marks:20140,
 expected_minutes:20160,post_lock_paired_closes:31,unique_close_days:8};
 const got=parsePaperForwardStatus(mature,id);
 assert.ok(got);
 assert.equal(forwardMilestones(got).closedProgressPct,100);
 assert.equal(forwardMilestones(got).evidenceReady,true);
 assert.equal(forwardMilestones({...got,parameter_drift_now:true}).evidenceReady,false);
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
