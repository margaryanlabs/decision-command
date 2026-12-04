import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(p,"utf8");

test("HELIX runtime funds open Paper before market snapshot and recovers authoritative state",()=>{
  const edge=src("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(edge,/captureHelixSettledFunding/);
  assert.match(edge,/stageHelixPaperFunding/);
  assert.match(edge,/vc_helix_paper_funding_commit/);
  assert.match(edge,/vc_helix_paper_funding_events/);
  assert.match(edge,/readTrustedRun/);
  assert.match(edge,/HELIX_QA_FUNDING_TRANSACTION_NOT_REFLECTED/);
  assert.match(edge,/FUNDING_UNRECONCILED/);
  assert.match(edge,/vc_helix_paper_qa_operator_halt/);
  assert.match(edge,/HELIX_QA_FUNDING_RECONCILIATION_UNAVAILABLE/);
  assert.ok(edge.indexOf("const discovered=runs as HelixPaperRun[]")<
    edge.indexOf("const symbols=[...new Set(approved.map"));
  assert.ok(edge.indexOf("captureHelixSettledFunding(discoveredRun.symbol,since)")<
    edge.indexOf("captureBinanceHelixSnapshot(symbol,10_000)"));
  assert.match(edge,/const HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(edge,/FUNDING_LEDGER_NOT_READY/);
  assert.doesNotMatch(edge,/placeOrder|fapi\/v1\/order|secretKey|apiSecret/);
});
test("HELIX risk source history and normal paper receipts cannot silently share an old clock",()=>{
  const edge=src("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(edge,/last_capture_at/);
  assert.match(edge,/authoritative\.lastCaptureAtMs/);
  assert.match(edge,/history\.observedAt\+1/);
  assert.match(edge,/fundingRecorded/);
  assert.match(edge,/fundingFailed/);
  assert.match(edge,/const approved:HelixPaperRun\[\]=\[\]/);
});
test("HELIX later funding re-capture is idempotent by immutable economic event",()=>{
  const patch=src("review/helix/qa-funding-idempotence-v6.sql");
  assert.match(patch,/e\.event_id=p_event_id/);
  assert.match(patch,/e\.funding_rate=p_funding_rate/);
  assert.match(patch,/e\.mark_price=p_mark_price/);
  assert.match(patch,/original_source_sha256/);
  assert.doesNotMatch(patch,/e\.source_sha256=p_source_sha256/);
  assert.match(patch,/SECURITY INVOKER/);
  assert.doesNotMatch(patch,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents/);
  const testSql=src("review/helix/qa-funding-transactional-smoke-v5.sql");
  assert.match(testSql,/QA_FUNDING_LATE_CAPTURE_REPLAY_FAILED/);
  assert.match(testSql,/ROLLBACK;\s*$/);
});
test("HELIX isolated QA bundler includes new funding modules and mandatory gates",()=>{
  const build=src("scripts/package-veto-helix-qa-edge.mjs");
  assert.match(build,/veto-helix-funding-feed\.ts/);
  assert.match(build,/veto-helix-funding-staging\.ts/);
  assert.match(build,/HELIX_PAPER_ENABLED/);
  assert.match(build,/HELIX_PAPER_SCHEDULER_SECRET/);
  assert.match(build,/gwkuwnjwlquolcnwlxug/);
  assert.doesNotMatch(build,/execSync\(.*deploy|deploy_edge_function/);
});
