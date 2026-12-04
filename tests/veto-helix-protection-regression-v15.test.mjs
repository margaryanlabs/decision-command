import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=path=>readFileSync(path,"utf8");

test("HELIX risk JSX both locales have legal commas between unsaved and invalid copy",()=>{
  const ui=file("src/components/charts/veto-helix-risk-mandate.tsx");
  assert.match(ui,/illustrationNote:"Капитал[^\n]+",\n\s+invalid:/);
  assert.match(ui,/illustrationNote:"Capital[^\n]+",\n\s+invalid:/);
  assert.match(ui,/getUser\(\)/);
  assert.match(ui,/status:"DRAFT",server_enforced:false/);
  assert.doesNotMatch(ui,/\.rpc\((?!"vc_helix_has_paper_access"\))|placeOrder|vc_helix_paper_qa_pilot_start\(/);
});
test("HELIX thin-book stop priority is ahead of all entry liquidity vetoes",()=>{
  const simulator=file("src/domain/veto-helix-paper-simulator.ts");
  const index=simulator.indexOf("function quoteOk");
  const exit=simulator.indexOf("if(run.open)return null;",index);
  const liquidity=simulator.indexOf("LIQUIDITY_OR_SPREAD_VETO",index);
  assert.ok(index>=0&&exit>index&&liquidity>exit);
  assert.match(simulator,/q\.at-q\.sourceAt>HELIX_PAPER_POLICY\.maxTickAgeMs/);
  assert.match(simulator,/const badQuote=quoteOk\(q,run,activeRisk\)/);
  assert.match(simulator,/hitStop\?\s*"STOP_AT_OBSERVED_BOOK"/);
  assert.match(simulator,/const exit=modelPrice\(q,p\.side,false\)/);
});
test("HELIX verified owner DRAFT upsert in QA SQL is rollback-only",()=>{
  const sql=file("review/helix/qa-risk-draft-auth-upsert-v11.sql");
  assert.match(sql,/SET LOCAL ROLE authenticated/);
  assert.match(sql,/ON CONFLICT\(owner_user_id\) DO UPDATE SET/);
  assert.match(sql,/HELIX_QA_AUTH_USER_FORGED_TIMESTAMP/);
  assert.match(sql,/HELIX_QA_AUTH_CROSS_OWNER_UPSERT_ACCEPTED/);
  assert.match(sql,/HELIX_QA_AUTH_OWNER_UPSERT_LEAKED/);
  assert.match(sql,/ROLLBACK;\s*$/);
  assert.doesNotMatch(sql,/\bCOMMIT;/);
});
test("HELIX safe QA packaging refuses to enable order-entry while funding coverage is incomplete",()=>{
  const edge=file("supabase/functions/veto-helix-paper-worker/index.ts");
  const simulator=file("src/domain/veto-helix-paper-simulator.ts");
  assert.match(edge,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(edge,/Deno\.env\.get\("HELIX_PAPER_ENABLED"\)!=="true"/);
  assert.match(edge,/vc_helix_paper_risk_snapshots/);
  assert.match(edge,/vc_helix_paper_funding_commit/);
  assert.match(simulator,/MODELED_ENTRY_UNAFFORDABLE/);
  assert.doesNotMatch(edge,/fapi\/v1\/order|placeOrder|apiSecret|signRequest/);
});
