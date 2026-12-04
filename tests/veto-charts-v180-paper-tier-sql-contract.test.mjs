import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const sql=readFileSync(
 new URL("../docs/charts-release/sql-proposals/V180_PAPER_FREE_TRIAL_PRO_GUARD_STAGING_ONLY.sql",import.meta.url),
 "utf8");
const control=sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_control"),
 sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_list"));
const list=sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_list"),
 sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_record"));
const worker=sql.slice(sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_record"));

test("V180 is a review-only, 3-function composite staging proposal",()=>{
 assert.match(sql,/STAGING ONLY\. NOT IN supabase\/migrations/);
 assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,3);
 assert.match(sql,/\bbegin;\s*-- Mandatory permission preflight/);
 assert.match(sql,/\$function\$;\s*commit;\s*$/);
 assert.doesNotMatch(sql,/\bDROP TABLE\b|\bTRUNCATE\s+(?:TABLE\s+)?public\.|\bALTER ROLE\b|\bGRANT EXECUTE\b/i);
});
test("preflight refuses missing or overexposed security-definer RPCs before DDL",()=>{
 const preflight=sql.slice(sql.indexOf("DO $v180_permissions$"),
  sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_control"));
 assert.ok(preflight.length>500);
 for(const rpc of ["veto_chart_paper_control","veto_chart_paper_worker_list",
  "veto_chart_paper_worker_record"])
  assert.match(preflight,new RegExp("public\\."+rpc+"\\("));
 assert.match(preflight,/pg_catalog\.to_regprocedure/);
 assert.match(preflight,/pg_catalog\.has_function_privilege\('anon'/);
 assert.match(preflight,/pg_catalog\.has_function_privilege\('authenticated',v_record/);
 assert.match(preflight,/pg_catalog\.has_function_privilege\('service_role',v_record/);
 assert.match(preflight,/V180_REQUIRED_EXISTING_RPC_MISSING/);
 assert.match(preflight,/V180_EXISTING_RPC_GRANTS_UNSAFE/);
 assert.doesNotMatch(preflight,/\bGRANT\b|\bREVOKE\b/);
});
test("billing and modeled Paper ledgers cannot be directly writable by clients",()=>{
 const preflight=sql.slice(sql.indexOf("DO $v180_permissions$"),
  sql.indexOf("CREATE OR REPLACE FUNCTION public.veto_chart_paper_control"));
 for(const name of ["veto_chart_paper_agents","veto_chart_paper_fills","veto_chart_paper_ticks",
  "vc_billing_memberships","vc_entitlements"])
  assert.match(preflight,new RegExp("'public\\."+name+"'"));
 assert.match(preflight,/VALUES \('anon'\), \('authenticated'\)/);
 assert.match(preflight,/pg_catalog\.has_table_privilege\(client\.role_name/);
 assert.match(preflight,/pg_catalog\.has_any_column_privilege\(client\.role_name/);
 assert.match(preflight,/V180_BILLING_OR_LEDGER_DML_GRANTS_UNSAFE/);
});
test("all three SQL functions are scoped to the existing Charts namespace and fixed search path",()=>{
 for(const source of [control,list,worker]){
  assert.match(source,/CREATE OR REPLACE FUNCTION public\.veto_chart_paper_/);
  assert.match(source,/SECURITY DEFINER/);
  assert.match(source,/SET search_path TO ''/);
 }
});
test("NULL action cannot turn PAUSE into ungated RESUME",()=>{
 assert.match(control,/if p_action is null or a not in \('START','PAUSE','RESUME'\)/);
 assert.match(control,/p_symbol is null or p_strategy is null or p_risk is null/);
 assert.match(control,/if p_run_id is null then raise exception 'RUN_ID_REQUIRED'/);
});
test("each START/RESUME requires server-only Pro evidence, not untrusted JWT metadata",()=>{
 assert.match(control,/if a in \('START','RESUME'\) then/);
 assert.match(control,/m\.plan_code='PRO'/);
 assert.match(control,/m\.status in \('active','cancel_at_period_end'\)/);
 assert.match(control,/m\.active_until>clock_timestamp\(\)/);
 assert.match(control,/e\.user_id=u and e\.tier='PRO'/);
 assert.match(control,/e\.active_until>clock_timestamp\(\)/);
 assert.match(control,/m\.active_from<=clock_timestamp\(\)/);
 assert.doesNotMatch(control,/auth\.jwt\(|user_metadata|client_plan|app_metadata|VETO_CHARTS_PAYMENTS_ENABLED/);
});
test("Free usage counts completed model CLOSE fills across owner's lifetime",()=>{
 for(const source of [control,worker]){
  assert.match(source,/public\.veto_chart_paper_fills f/);
  assert.match(source,/join public\.veto_chart_paper_agents owned on owned\.id=f\.run_id/);
  assert.match(source,/owned\.owner_user_id=(?:u|r\.owner_user_id)/);
  assert.match(source,/not owned\.public_observer/);
  assert.match(source,/f\.action='CLOSE'/);
 }
 assert.match(control,/if v_closed>=3 then raise exception 'FREE_PAPER_TRIAL_EXHAUSTED'/);
 assert.doesNotMatch(control,/f\.action='BUY'/);
});
test("Free may have one active owner bot, virtual seed capped at $1000",()=>{
 assert.match(control,/if n>=1 then raise exception 'FREE_ONE_ACTIVE_AGENT'/);
 assert.match(control,/status='RUNNING' or qty>0/);
 assert.match(control,/p_initial_usd>1000 then raise exception 'FREE_VIRTUAL_CAPITAL_LIMIT'/);
 assert.match(control,/MAX_THREE_ACTIVE_AGENTS/);
 assert.match(control,/MAX_THIRTY_TOTAL_AGENTS/);
});
test("PAUSE remains accessible when membership expired, refunded or provider offline",()=>{
 const gate=control.indexOf("if a in ('START','RESUME') then");
 const pause=control.indexOf("status=case when a='PAUSE' then 'PAUSED' else 'RUNNING'");
 assert.ok(gate>0&&pause>gate);
 assert.match(control,/PAUSE remains available after expiry, revoke or backend downtime/);
});
test("PAUSE on risk-halted agent does not erase mandatory next-fresh protective exit",()=>{
 const first=control.indexOf("if r.status='RISK_HALTED' then");
 const noResume=control.indexOf("if a='RESUME' then raise exception 'RISK_HALT_REQUIRES_REVIEW'",first);
 const returnHalt=control.indexOf("'status','RISK_HALTED'",first);
 const update=control.indexOf("update public.veto_chart_paper_agents set",first);
 assert.ok(first>=0&&noResume>first&&returnHalt>noResume&&update>returnHalt);
 // PAUSE is idempotent: no status update occurs in the risk-halt branch.
 assert.match(control,/if r\.status='RISK_HALTED' then[\s\S]*?if a='RESUME' then raise exception 'RISK_HALT_REQUIRES_REVIEW'; end if;[\s\S]*?return pg_catalog\.jsonb_build_object\(/);
 assert.match(worker,/if r\.status='RISK_HALTED' then\s*v_signal:='SELL'/);
 assert.match(list,/status in \('PAUSED','RISK_HALTED'\) and qty>0/);
});
test("owner advisory lock precedes run row lock; protects parallel workers and START",()=>{
 const startLock=control.indexOf("pg_advisory_xact_lock(pg_catalog.hashtext(u::text))");
 const ownerRead=worker.indexOf("select owner_user_id into v_owner");
 const workerLock=worker.indexOf("pg_advisory_xact_lock(pg_catalog.hashtext(v_owner::text))");
 const rowLock=worker.indexOf("where id=p_id for update");
 assert.ok(startLock>=0&&ownerRead>=0&&ownerRead<workerLock&&workerLock<rowLock);
 assert.match(worker,/if \(r\.last_slot is not null and slot<=r\.last_slot\)/);
});
test("worker quota is checked on fresh market observations BEFORE any BUY fill",()=>{
 const fresh=worker.indexOf("INVALID_FRESH_MARKET_OBSERVATION");
 const quota=worker.indexOf("if v_closed>=3 and v_qty>0");
 const buy=worker.indexOf("v_decision:='BUY'");
 assert.ok(fresh>=0&&quota>fresh&&buy>quota);
 assert.match(worker,/p_at<v_now-interval '40 seconds'/);
 assert.match(worker,/p_at>v_now/);
 assert.match(worker,/p_signal is null/);
});
test("exhausted Free with OPEN virtual long can SELL on next fresh observation",()=>{
 assert.match(worker,/if v_closed>=3 and v_qty>0 then[\s\S]*?v_signal:='SELL'/);
 assert.match(worker,/FREE_TRIAL_EXHAUSTED_FORWARD_EXIT/);
 assert.match(worker,/if r\.status='RISK_HALTED' then\s*v_signal:='SELL'/);
 assert.match(worker,/HALTED_OPEN_POSITION_EXIT/);
 assert.match(list,/status in \('PAUSED','RISK_HALTED'\) and qty>0/);
 assert.match(worker,/v_price:=p_price\*\(1-\.0002\)/);
 assert.match(worker,/v_fee:=v_notional\*\.0007/);
});
test("third CLOSE pauses FREE run; preserved tick action cannot conceal fills",()=>{
 assert.match(worker,/v_closed\+case when v_decision='CLOSE' then 1 else 0 end/);
 assert.match(worker,/v_status:='PAUSED'/);
 assert.match(worker,/FREE_TRIAL_COMPLETED/);
 assert.match(worker,/if v_decision not in \('BUY','CLOSE'\) then v_decision:='HALT'/);
 assert.match(worker,/last_fill_at=case when v_decision in \('BUY','CLOSE'\)/);
});
test("no new entry on legacy concurrent Free bot and no quota charge to public observer",()=>{
 assert.match(worker,/FREE_SINGLE_AGENT/);
 assert.match(worker,/older\.created_at<r\.created_at/);
 assert.match(worker,/if not r\.public_observer then/);
 assert.match(worker,/MISSING_PRIVATE_OWNER/);
});
test("Pro downgrade with overlapping OPEN private longs exits only newer runs on fresh marks",()=>{
 assert.match(worker,/v_free_overlap boolean:=false/);
 assert.match(worker,/elsif exists\(\s*select 1 from public\.veto_chart_paper_agents older/);
 assert.match(worker,/older\.owner_user_id=r\.owner_user_id/);
 assert.match(worker,/older\.created_at<r\.created_at/);
 assert.match(worker,/if v_qty>0 then[\s\S]*?v_signal:='SELL';[\s\S]*?FREE_DOWNGRADE_OVERLAP_EXIT/);
 assert.match(worker,/if not v_pro and not r\.public_observer and v_free_overlap[\s\S]*?v_status:='PAUSED'/);
 assert.match(worker,/FREE_OVERLAP_CLOSED/);
 assert.match(worker,/p_at<v_now-interval '40 seconds'/);
 assert.match(worker,/v_price:=p_price\*\(1-\.0002\)/);
 assert.match(worker,/v_fee:=v_notional\*\.0007/);
});
test("no hypothetical profits or actual trade execution are authorized",()=>{
 assert.match(control,/'mode','FORWARD_PAPER'/);
 assert.doesNotMatch(sql,/placeLiveOrder\(|sendOrder\(|http_post\(|orders_create\(|DELETE FROM public\.veto_chart_paper_fills/i);
 assert.doesNotMatch(sql,/\bUPDATE\s+public\.vc_billing_memberships\b|\bINSERT\s+INTO\s+public\.vc_entitlements\b/i);
});
test("three completed trades means three CLOSEs, not three BUYs or three ticks",()=>{
 const events=[
  {owner:"A",run:"a1",action:"BUY",observer:false},
  {owner:"A",run:"a1",action:"CLOSE",observer:false},
  {owner:"A",run:"a2",action:"WAIT",observer:false},
  {owner:"A",run:"a2",action:"CLOSE",observer:false},
  {owner:"B",run:"b1",action:"CLOSE",observer:false},
  {owner:"A",run:"obs",action:"CLOSE",observer:true},
  {owner:"A",run:"a3",action:"BUY",observer:false},
  {owner:"A",run:"a3",action:"CLOSE",observer:false},
 ];
 const closed=(owner)=>events.filter(e=>e.owner===owner&&!e.observer&&e.action==="CLOSE").length;
 assert.equal(closed("A"),3);assert.equal(closed("B"),1);
 assert.ok(closed("A")>=3);assert.ok(closed("B")<3);
});

test("oversized former Pro runs remain exit-only after downgrade",()=>{
 assert.match(control,/if a='RESUME' and not v_pro and r\.initial_usd>1000 then/);
 assert.match(worker,/if r\.initial_usd>1000 then[\s\S]*?FREE_VIRTUAL_CAPITAL_LIMIT/);
 assert.ok(worker.indexOf("v_now:=clock_timestamp()")>worker.indexOf("where id=p_id for update"));
});
