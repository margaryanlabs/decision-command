import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const sql = readFileSync(new URL("../supabase/migrations/20261108150000_veto_private_hindsight_lab.sql",import.meta.url),"utf8");
const worker = readFileSync(new URL("../supabase/functions/veto-private-hindsight-worker/index.ts",import.meta.url),"utf8");
const ui = readFileSync(new URL("../src/components/agent/private-hindsight-lab.tsx",import.meta.url),"utf8");
const page = readFileSync(new URL("../src/routes/_shell.paper-trading.tsx",import.meta.url),"utf8");

test("hindsight is private to admin-entitled owners", () => {
  assert.match(sql,/raw_app_meta_data\s*->>\s*'veto_private_hindsight_access'/);
  assert.match(sql,/PRIVATE_ACCESS_REQUIRED/);
  assert.match(sql,/where id=p_run_id and owner_user_id=v_uid for update/);
  assert.match(sql,/where owner_user_id=v_uid order by created_at desc limit 30/);
  assert.match(sql,/alter table veto.private_hindsight_runs enable row level security/);
  assert.match(sql,/alter table veto.private_hindsight_trades enable row level security/);
  assert.match(sql,/grant execute on function public.veto_private_hindsight_worker_record\(uuid,timestamptz,numeric,numeric\)\s+to service_role/);
  assert.match(page,/hindsightAllowed/);
  assert.match(page,/id !== "hindsight" \|\| hindsightAllowed/);
});
test("recording is visibly ex-post, not a forward fill", () => {
  assert.match(sql,/EX_POST_OPTIMAL_DIRECTION/);
  assert.match(sql,/generated_at timestamptz not null default clock_timestamp\(\)/);
  assert.match(sql,/generated_at > exited_at/);
  assert.match(sql,/p_bar_start \+ interval '1 minute' > v_now - interval '3 seconds'/);
  assert.match(sql,/v_side:=case when p_close>=p_open/);
  assert.match(sql,/if v_pnl <= 0 then/);
  assert.match(ui,/EX-POST \/ NOT LIVE PAPER/);
  assert.match(ui,/trade.generated_at/);
  assert.match(ui,/trade.bar_at/);
});
test("server scheduler fetches strictly completed public market candles", () => {
  assert.match(worker,/veto_paper_lab_verify_scheduler/);
  assert.match(worker,/x-veto-paper-scheduler/);
  assert.match(worker,/candleSnapshot/);
  assert.match(worker,/interval: "1m"/);
  assert.match(worker,/end > now - 3000/);
  assert.match(worker,/veto_private_hindsight_worker_record/);
  assert.doesNotMatch(worker,/orderApi|placeOrder|exchangeOrder|signTransaction/);
});
test("private hindsight cannot overwrite observed paper ledgers", () => {
  assert.doesNotMatch(sql,/(insert into|update|delete from)\s+veto\.paper_lab_(runs|marks|fills)/i);
  assert.doesNotMatch(sql,/(insert into|update|delete from)\s+veto\.paper_execution_fills/i);
  assert.match(sql,/veto.private_hindsight_runs/);
  assert.match(sql,/veto.private_hindsight_trades/);
});
