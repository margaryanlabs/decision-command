import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("HELIX V10 immutable server snapshot exists and is not owner-writable",()=>{
  const sql=read("review/helix/qa-bound-risk-mandate-v10.sql");
  assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.vc_helix_paper_risk_snapshots/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/GRANT SELECT ON public\.vc_helix_paper_risk_snapshots TO authenticated/);
  assert.doesNotMatch(sql,/GRANT (?:INSERT|UPDATE|DELETE).*public\.vc_helix_paper_risk_snapshots TO authenticated/);
  assert.match(sql,/CHECK\(leverage=1\)/);
  assert.match(sql,/CHECK\(paper_only=true\)/);
  assert.match(sql,/vc_helix_qa_snapshot_mode_caps/);
  assert.match(sql,/v_draft\.last_edited_at/);
  assert.match(sql,/FOR SHARE/);
  assert.match(sql,/HELIX_QA_RISK_DRAFT_REQUIRED/);
  assert.match(sql,/HELIX_QA_BOUND_RISK_MANDATE_REQUIRED/);
  assert.match(sql,/HELIX_MANDATE_DIRECTION_BLOCKED/);
  assert.match(sql,/HELIX_MANDATE_ENTRY_RISK_EXCEEDED/);
  assert.match(sql,/HELIX_MANDATE_DAILY_TRADE_CAP/);
  assert.match(sql,/HELIX_MANDATE_DRAWDOWN_STOP/);
  assert.match(sql,/vc_helix_paper_worker_list/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents|zomtqhwbkzvgbaxfzxvs/);
});
test("HELIX QA mutation tests rollback and force intentional invalid OPEN to fail",()=>{
  const fixture=read("review/helix/qa-transactional-smoke.sql");
  const bind=read("review/helix/qa-bound-risk-mandate-smoke-v10.sql");
  for(const sql of [fixture,bind]){
    assert.match(sql,/BEGIN;/);
    assert.match(sql,/ROLLBACK;\s*$/);
    assert.doesNotMatch(sql,/\bCOMMIT;/);
  }
  assert.match(fixture,/HELIX_PROFILE_STOP_VETO_FAILED/);
  assert.match(fixture,/HELIX_PROFILE_DIRECTION_VETO_FAILED/);
  assert.match(fixture,/HELIX_FORGED_STOP_ACCEPTED/);
  assert.match(fixture,/HELIX_WRONG_DIRECTION_ACCEPTED/);
  assert.match(bind,/HELIX_QA_ACTIVE_SNAPSHOT_FOLLOWED_EDITABLE_DRAFT/);
  assert.match(bind,/HELIX_QA_OWNER_B_SNAPSHOT_MUTATION_ALLOWED/);
});
test("HELIX owner settings save only a DRAFT with real auth and confirmed server ack",()=>{
  const ui=read("src/components/charts/veto-helix-risk-mandate.tsx");
  assert.match(ui,/db\.auth\.getUser\(\)/);
  assert.match(ui,/vc_helix_paper_risk_drafts/);
  assert.match(ui,/\.eq\("owner_user_id",uid\)/);
  assert.match(ui,/\.upsert\(/);
  assert.match(ui,/\{onConflict:"owner_user_id"\}/);
  assert.match(ui,/status:"DRAFT",server_enforced:false/);
  assert.match(ui,/saved\.data\.server_enforced!==false/);
  assert.match(ui,/setDraftStatus\(edits\.current===revision\?"SAVED":"MODIFIED"\)/);
  assert.match(ui,/riskDraftState|draftStatus/);
  assert.doesNotMatch(ui,/vc_helix_paper_commit\(|vc_helix_paper_qa_pilot_start\(|placeOrder|localStorage|sessionStorage/);
  const css=read("src/components/charts/veto-helix-risk-mandate.css");
  assert.match(css,/\.vhr-draft-controls/);
  assert.match(css,/\.vhr-save:disabled/);
});
test("HELIX bundled QA Edge includes immutable risk parser and all safety gates",()=>{
  const source=read("supabase/functions/veto-helix-paper-worker/index.ts");
  const pack=read("scripts/package-veto-helix-qa-edge.mjs");
  assert.match(source,/parseHelixBoundRisk/);
  assert.match(source,/vc_helix_paper_risk_snapshots/);
  assert.match(source,/vc_helix_paper_qa_operator_halt/);
  assert.match(source,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(source,/HELIX_QA_ONLY="https:\/\/gwkuwnjwlquolcnwlxug\.supabase\.co"/);
  assert.doesNotMatch(source,/fapi\/v1\/order|placeOrder|privateKey/);
  assert.match(pack,/veto-helix-risk-mandate\.ts/);
  assert.match(pack,/veto-helix-runtime-risk\.ts/);
  assert.match(pack,/HELIX_PAPER_ENABLED/);
  assert.doesNotMatch(pack,/deploy_edge_function|cron\.schedule/);
});
