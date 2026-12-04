import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source=(name)=>readFileSync(name,"utf8");

test("HELIX QA admission V4 prevents Paper OPEN without private invitation",()=>{
  const sql=source("review/helix/qa-worker-admission-v4.sql");
  assert.match(sql,/vc_helix_qa_pilot_invites/);
  assert.match(sql,/vc_helix_qa_pilot_gate/);
  assert.match(sql,/i\.status='CONSUMED'/);
  assert.match(sql,/g\.enabled=true/);
  assert.match(sql,/HELIX_QA_ADMISSION_DISABLED/);
  assert.match(sql,/SECURITY INVOKER/g);
  assert.match(sql,/TO service_role/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents/);
});
test("HELIX QA worker queue still includes open protective paper positions when enrollment is off",()=>{
  const sql=source("review/helix/qa-worker-admission-v4.sql");
  assert.match(sql,/r\.status='RUNNING' AND g\.enabled=true AND i\.status='CONSUMED'/);
  assert.match(sql,/OR jsonb_typeof\(r\.state_jsonb->'open'\)='object'/);
  assert.match(sql,/LIMIT 13/);
  const receipt=source("review/helix/qa-worker-admission-smoke-v4.sql");
  assert.match(receipt,/QA_DISABLED_GATE_ABANDONED_OPEN_POSITION/);
  assert.match(receipt,/QA_DISABLED_OPEN_NOT_BLOCKED/);
  assert.match(receipt,/QA_RISK_HALTED_OPEN_POSITION_LOST/);
  assert.match(receipt,/ROLLBACK;\s*$/);
});
test("HELIX QA Paper worker halts on any lost public market source, never opens real orders",()=>{
  const edge=source("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(edge,/sourcesFailed/);
  assert.match(edge,/vc_helix_paper_qa_operator_halt/);
  assert.match(edge,/HELIX_QA_MARKET_DATA_UNAVAILABLE/);
  assert.match(edge,/haltedOnSourceLoss/);
  assert.match(edge,/const HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(edge,/FUNDING_LEDGER_NOT_READY/);
  assert.match(edge,/advanceHelixPaper\(run,sample.quote,null,null,bound\)/);
  assert.match(edge,/withheldForFunding/);
  assert.match(edge,/Deno\.env\.get\("HELIX_PAPER_ENABLED"\)!=="true"/);
  assert.match(edge,/Deno\.env\.get\("HELIX_PAPER_MODE"\)!=="PROSPECTIVE_PAPER"/);
  assert.match(edge,/https:\/\/gwkuwnjwlquolcnwlxug.supabase.co/);
  assert.doesNotMatch(edge,/fapi\/v1\/order|placeOrder|secretKey|API_SECRET/);
});
test("HELIX full transaction fixture now supplies rollback-only invite and operator switch",()=>{
  const sql=source("review/helix/qa-transactional-smoke.sql");
  assert.match(sql,/vc_helix_qa_pilot_invites/);
  assert.match(sql,/vc_helix_qa_pilot_gate/);
  assert.match(sql,/status,consumed_at,run_id/);
  assert.match(sql,/WAIT/);
  assert.match(sql,/CLOSE/);
  assert.match(sql,/ROLLBACK;\s*$/);
});
