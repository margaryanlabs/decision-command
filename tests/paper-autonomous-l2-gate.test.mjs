import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const sql=readFileSync(new URL("../db/migrations/20261012_veto_paper_autonomous_l2_entry_gate.sql",import.meta.url),"utf8");
const worker=readFileSync(new URL("../supabase/functions/veto-paper-lab-worker/index.ts",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
const gate=sql.slice(sql.indexOf("create or replace function public.veto_paper_lab_worker_tick("));
test("BUY requires recent same-minute, matching symbol and server-approved L2",()=>{
 assert.match(gate,/if v_dec='BUY' then[\s\S]*?not exists[\s\S]*?veto\.paper_lab_l2_evidence/);
 assert.match(gate,/e\.slot=v_slot and e\.symbol=r\.symbol/);
 assert.match(gate,/e\.eligible and e\.observed_at>=v_now-interval '30 seconds'/);
 assert.match(gate,/v_dec:='BLOCKED';v_reason:='ENTRY_L2_UNVERIFIED'/);
});
test("SELL risk exits precede new BUY gate and do not require L2",()=>{
 const exits=gate.indexOf("elsif r.qty>0 then");
 const buy=gate.indexOf("if v_dec='BUY' then");
 const close=gate.indexOf("elsif v_dec='CLOSE' then");
 assert.ok(exits>0&&buy>exits&&close>buy);
 assert.match(gate,/v_reason:='STOP_LOSS'/);
 assert.match(gate,/v_reason:='TAKE_PROFIT'/);
 assert.ok(gate.indexOf("elsif p_volume_24h < 5000000")>exits);
});
test("preflight computes risk in PostgreSQL rather than trusting client verdict",()=>{
 assert.match(sql,/create or replace function public\.veto_paper_lab_worker_l2_gate/);
 assert.match(sql,/v_expected:=least\(r\.cash_usd\/1\.001/);
 assert.match(sql,/v_spread>25/);
 assert.match(sql,/p_coverage_pct<99\.5/);
 assert.match(sql,/p_impact_bps>50/);
 assert.match(sql,/v_reason:='L2_STALE'/);
 assert.match(sql,/on conflict\(run_id,slot\) do update/);
});
test("privacy: owner-only read RPC, no unauthenticated table access",()=>{
 assert.match(sql,/alter table veto\.paper_lab_l2_evidence enable row level security/);
 assert.match(sql,/revoke all on veto\.paper_lab_l2_evidence from public,anon,authenticated/);
 assert.match(sql,/where a\.owner_user_id=\(select auth\.uid\(\)\)/);
 assert.match(sql,/grant execute on function public\.veto_paper_lab_worker_l2_gate[\s\S]*?to service_role/);
});
test("Edge reads only public L2 and never calls exchange order endpoints",()=>{
 assert.match(worker,/body:JSON\.stringify\(\{type:"l2Book",coin:symbol\}\)/);
 assert.match(worker,/client\.rpc\("veto_paper_lab_worker_l2_gate"/);
 assert.ok(worker.indexOf('client.rpc("veto_paper_lab_worker_l2_gate"')<worker.indexOf('client.rpc(tickFunction'));
 assert.match(worker,/engine_version === "DIRECTIONAL_V2"/);
 assert.match(worker,/veto_paper_lab_worker_tick_directional/);
 assert.doesNotMatch(worker,/\/exchange|\/order|\/place_order|privateKey|secretKey|submitOrder|createOrder/);
});
test("UI distinguishes observed funding from actual paper costs",()=>{
 assert.match(ui,/fundingValid/);
 assert.match(ui,/NOT a cash-only account debit/);
 assert.match(ui,/Closing an existing position never requires new-entry approval/);
 assert.match(ui,/modeled per observed minute/);
});
