import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=(path)=>readFileSync(path,"utf8");

test("HELIX QA chain verifier recomputes exact hash over every source, event and post-state",()=>{
  const sql=source("review/helix/qa-chain-integrity-v7.sql");
  assert.match(sql,/vc_helix_paper_qa_verify_chain/);
  assert.match(sql,/SECURITY INVOKER/);
  assert.match(sql,/pg_catalog\.sha256/);
  assert.match(sql,/tick\.source_sha256/);
  assert.match(sql,/tick\.ordinal::text/);
  assert.match(sql,/tick\.captured_at::text/);
  assert.match(sql,/tick\.event_jsonb::text/);
  assert.match(sql,/tick\.state_after_jsonb::text/);
  assert.match(sql,/BROKEN_HASH_OR_PROTOCOL/);
  assert.match(sql,/FUNDING_LEDGER_DIVERGENCE/);
  assert.match(sql,/FUNDING_MATH_DIVERGENCE/);
  assert.match(sql,/RUN_HEAD_OR_FUNDING_COUNT_MISMATCH/);
  assert.match(sql,/CHAIN_VERIFIED/);
  assert.match(sql,/MODELED_PAPER_NOT_EXCHANGE_ATTESTED/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.vc_helix_paper_qa_verify_chain\(uuid\)[\s\S]*?TO service_role/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents/);
});
test("HELIX protects after-receipt state except an auditable owner-linked operator halt",()=>{
  const sql=source("review/helix/qa-chain-run-head-v8.sql");
  assert.match(sql,/UNLOGGED_RUN_STATE_MUTATION/);
  assert.match(sql,/r\.state_jsonb=pg_catalog\.jsonb_set/);
  assert.match(sql,/vc_helix_operator_actions/);
  assert.match(sql,/a\.owner_user_id=r\.owner_user_id/);
  assert.match(sql,/a\.action='PAPER_RISK_HALT'/);
  assert.match(sql,/a\.recorded_at>=v_last_at/);
  assert.doesNotMatch(sql,/SECURITY DEFINER/);
});
test("HELIX chain QA fixtures are fully rolled back, including deliberate tampering",()=>{
  for(const path of [
    "review/helix/qa-funding-transactional-smoke-v5.sql",
    "review/helix/qa-chain-operator-smoke-v8.sql",
  ]){
    const sql=source(path);
    assert.match(sql,/BEGIN;/);
    assert.match(sql,/ROLLBACK;\s*$/);
    assert.match(sql,/vc_helix_paper_qa_verify_chain/);
    assert.match(sql,/UNLOGGED_RUN_STATE_MUTATION|QA_HELIX_RUN_HEAD_TAMPER_UNDETECTED/);
    assert.doesNotMatch(sql,/COMMIT;/);
  }
});
test("HELIX strict TypeScript JSON access and funding receipt digit parser stay correct",()=>{
  const center=source("src/components/charts/veto-helix-command-center.tsx");
  const funding=source("src/domain/veto-helix-funding-feed.ts");
  const book=source("src/domain/veto-helix-binance-feed.ts");
  assert.ok(center.includes(String.raw`/^helix_funding_(BTC|ETH|SOL)_\d{13}$/`));
  assert.ok(!center.includes(String.raw`/^helix_funding_(BTC|ETH|SOL)_\\d{13}$/`));
  // Check specifically the unsafe parse paths, not typed JSX view models.
  for(const bad of [
    "asRecord(r?.state_jsonb)",
    "const f=asRecord(x),rate=number(f?.funding_rate)",
    "ev.mode!==",
    "fill?.netPnlUsd",
    "asRecord(x.event_jsonb[\"modeledFill\"])?.kind",
  ]){
    assert.ok(!center.includes(bad),"Unsafe dynamic JSON access: "+bad);
  }
  assert.match(book,/p\.raw\["markPrice"\]/);
  assert.match(book,/b\.raw\["lastUpdateId"\]/);
  assert.match(funding,/x\["fundingRate"\]/);
});
