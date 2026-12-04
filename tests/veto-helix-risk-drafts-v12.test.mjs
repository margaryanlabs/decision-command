import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(p,"utf8");
test("HELIX owner risk drafts are research-only with RLS and immutable ceiling checks",()=>{
  const sql=read("review/helix/qa-risk-drafts-v9.sql");
  assert.match(sql,/vc_helix_paper_risk_drafts/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/owner_user_id=\(SELECT auth\.uid\(\)\)/);
  assert.match(sql,/WITH CHECK\(owner_user_id=\(SELECT auth\.uid\(\)\)\)/);
  assert.match(sql,/vc_helix_qa_profile_caps/);
  assert.match(sql,/CHECK\(server_enforced=false\)/);
  assert.match(sql,/CHECK\(status='DRAFT'\)/);
  assert.match(sql,/mode='CAPITAL_GUARD'.*risk_per_trade_pct<=0\.05/);
  assert.match(sql,/mode='DYNAMIC'.*risk_per_trade_pct<=0\.25/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_helix_paper_commit\(|vc_billing_orders|placeOrder/);
});
test("HELIX owner profile QA fixture rolls back all accounts and disallows privilege escalation",()=>{
  const fixture=read("review/helix/qa-risk-drafts-smoke-v9.sql");
  assert.match(fixture,/BEGIN;/);
  assert.match(fixture,/ROLLBACK;\s*$/);
  assert.match(fixture,/HELIX_QA_CROSS_OWNER_CREATE_ALLOWED/);
  assert.match(fixture,/HELIX_QA_GUARD_RISK_CAP_BYPASSED/);
  assert.match(fixture,/HELIX_QA_OWNER_ENABLED_SERVER_RISK/);
  assert.match(fixture,/HELIX_QA_RISK_OWNER_B_DATA_LEAK/);
  assert.match(fixture,/HELIX_QA_RISK_THIRD_PARTY_ACCESS/);
});
