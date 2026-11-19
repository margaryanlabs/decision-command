import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(file,"utf8");
test("HELIX Command Center shows server-bound active-run risk, not global fixed 0.25%",()=>{
  const ui=read("src/components/charts/veto-helix-command-center.tsx");
  assert.match(ui,/vc_helix_paper_risk_snapshots/);
  assert.match(ui,/\.eq\("run_id",active\.id\)\.abortSignal\(signal\)\.maybeSingle\(\)/);
  assert.match(ui,/parseBoundRisk\(mandateRow\.data,owner,active\.id\)/);
  assert.match(ui,/r\["owner_user_id"\]!==owner/);
  assert.match(ui,/s\["status"\]!==r\["status"\]/);
  assert.match(ui,/s\["sequence"\]!==r\["sequence"\]/);
  assert.match(ui,/r\["paper_only"\]!==true/);
  assert.match(ui,/r\["leverage"\]!==1/);
  assert.match(ui,/risk_per_trade_pct\.toFixed\(3\)/);
  assert.match(ui,/boundRisk\.mode/);
  assert.match(ui,/boundRisk\.daily_stop_pct/);
  assert.match(ui,/boundRisk\.gross_exposure_pct/);
  assert.match(ui,/value=\{boundRisk\?/);
  assert.doesNotMatch(ui,/label=\{t\.risk\} value="0\.25%"/);
  assert.doesNotMatch(ui,/\.insert\(|\.upsert\(|\.rpc\(|placeOrder|fapi\/v1\/order/);
});
test("HELIX active risk read is RLS owner-scoped and never editable in client",()=>{
  const schema=read("review/helix/qa-bound-risk-mandate-v10.sql");
  assert.match(schema,/vc_helix_paper_risk_snapshots ENABLE ROW LEVEL SECURITY/);
  assert.match(schema,/GRANT SELECT ON public\.vc_helix_paper_risk_snapshots TO authenticated/);
  assert.doesNotMatch(schema,/GRANT UPDATE ON public\.vc_helix_paper_risk_snapshots TO authenticated/);
  assert.match(schema,/USING\(owner_user_id=\(SELECT auth\.uid\(\)\)/);
});
