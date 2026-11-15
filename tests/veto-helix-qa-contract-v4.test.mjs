import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(path,"utf8");

test("HELIX QA financial CAS rejects silent capital adjustments",()=>{
  const sql=read("review/helix/qa-financial-invariants-v2-20261115124105.sql");
  assert.match(sql,/SECURITY INVOKER/);
  assert.match(sql,/HELIX_NONFILL_FINANCIAL_MUTATION/);
  assert.match(sql,/HELIX_OPEN_FINANCIAL_INVARIANT/);
  assert.match(sql,/HELIX_CLOSE_FINANCIAL_INVARIANT/);
  assert.match(sql,/lastEntryEvidenceAt/);
  assert.match(sql,/modeledFill/);
  assert.match(sql,/balanceUsd/);
  assert.match(sql,/source_sha256/);
  assert.doesNotMatch(sql,/cron\.schedule|veto_chart_paper_worker_record/);
});
test("HELIX operator pilot requires a disabled-by-default QA gate and an invite",()=>{
  const sql=read("review/helix/qa-operator-pilot-v3.sql");
  assert.match(sql,/enabled boolean NOT NULL DEFAULT false/);
  assert.match(sql,/ON CONFLICT\(id\) DO NOTHING/);
  assert.match(sql,/HELIX_QA_PILOT_GATE_DISABLED/);
  assert.match(sql,/HELIX_QA_PILOT_INVITE_REQUIRED/);
  assert.match(sql,/HELIX_QA_MAX_TWELVE_PILOTS/);
  assert.match(sql,/HELIX_QA_ONE_PILOT_PER_OWNER/);
  assert.match(sql,/email_confirmed_at IS NOT NULL/);
  assert.match(sql,/is_anonymous=false/);
  assert.match(sql,/SECURITY INVOKER/g);
  assert.match(sql,/PAPER_RISK_HALT/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.vc_helix_paper_qa_operator_halt[\s\S]*?TO service_role/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.vc_helix_paper_qa_pilot_start[\s\S]*?TO service_role/);
  assert.doesNotMatch(sql,/cron\.schedule\(|veto_chart_paper_agents|vc_billing_orders|zomtqhwbkzvgbaxfzxvs/);
});
test("HELIX QA paper exercises are transactionally rolled back",()=>{
  for(const path of ["review/helix/qa-transactional-smoke.sql",
    "review/helix/qa-pilot-operator-smoke.sql"]){
    const sql=read(path);
    assert.match(sql,/BEGIN;/);
    assert.match(sql,/ROLLBACK;\s*$/);
    assert.match(sql,/auth\.users/);
    assert.doesNotMatch(sql,/COMMIT;/);
  }
});
test("HELIX premium desk includes owner-scoped operator safety audit, no admin controls",()=>{
  const source=read("src/components/charts/veto-helix-command-center.tsx");
  assert.match(source,/vc_helix_operator_actions/);
  assert.match(source,/parseAction/);
  assert.match(source,/eq\("run_id",active\.id\)/);
  assert.match(source,/interventions\.map/);
  assert.match(source,/READ ONLY/);
  assert.doesNotMatch(source,/vc_helix_paper_qa_operator_halt\(/);
  assert.doesNotMatch(source,/service_role|SUPABASE_SERVICE_ROLE_KEY|submitOrder/);
});
