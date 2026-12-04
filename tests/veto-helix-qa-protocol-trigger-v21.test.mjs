import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");

test("HELIX immutable QA tick append trigger rejects null or altered mandatory protocol fields",()=>{
  const sql=read("review/helix/qa-independent-tick-protocol-trigger-v14.sql");
  assert.match(sql,/CREATE OR REPLACE FUNCTION public\.vc_helix_qa_assert_tick_protocol_v14/);
  assert.match(sql,/SECURITY INVOKER SET search_path=''/);
  assert.match(sql,/BEFORE INSERT ON public\.vc_helix_paper_ticks/);
  assert.match(sql,/NEW\.event_jsonb->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY'/);
  assert.match(sql,/NEW\.event_jsonb->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1'/);
  assert.match(sql,/v_action IS NULL OR v_action NOT IN/);
  assert.match(sql,/NEW\.state_after_jsonb->>'runId' IS DISTINCT FROM NEW\.run_id::text/);
  assert.match(sql,/NEW\.state_after_jsonb->>'ownerId' IS DISTINCT FROM v_owner::text/);
  assert.match(sql,/NEW\.state_after_jsonb->>'symbol' IS DISTINCT FROM v_symbol/);
  assert.match(sql,/NEW\.state_after_jsonb->>'sequence'\)::bigint IS DISTINCT FROM NEW\.ordinal/);
  assert.match(sql,/NEW\.state_after_jsonb->>'lastTickAt'\)::bigint IS DISTINCT FROM/);
  assert.match(sql,/v_action<>'MODELED_FUNDING'/);
  assert.match(sql,/HELIX_QA_TICK_MARKET_CAPTURE_CLOCK_INVALID/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents|fapi\/v1\/order/);
});

test("HELIX adversarial QA fixture tests ten malformed events and one rehashed invalid chain with rollback",()=>{
  const fixture=read("review/helix/qa-null-safe-adversarial-smoke-v12.sql");
  for(const label of [
    "NULL_MODE","NULL_PROTOCOL","NULL_ACTION","NULL_STATUS",
    "NULL_SEQUENCE","NULL_LAST_TICK","NULL_RUN_ID","NULL_OWNER_ID",
    "NULL_SYMBOL","NULL_SOURCE",
  ]){
    assert.match(fixture,new RegExp("V12_"+label+"_UNEXPECTEDLY_ACCEPTED"));
  }
  assert.match(fixture,/V12_AUDITOR_ACCEPTED_REHASHED_NULL_PROTOCOL/);
  assert.match(fixture,/V12_RESTORED_VALID_CHAIN_FAILED/);
  assert.match(fixture,/QA_UNAUDITED_BALANCE_TAMPER_UNDETECTED/);
  assert.match(fixture,/ROLLBACK;\s*$/);
  assert.doesNotMatch(fixture,/\bCOMMIT;/);
});

test("HELIX protocol null-safe migration preserves competing risk accounting by using independent trigger",()=>{
  const v13=read("review/helix/qa-risk-accounting-open-equity-v13.sql");
  const v14=read("review/helix/qa-independent-tick-protocol-trigger-v14.sql");
  assert.match(v13,/HELIX_QA_RISK_ACCOUNTING_HEAD_INVALID/);
  assert.match(v13,/HELIX_QA_INTRADAY_RISK_RESET_FORBIDDEN/);
  assert.match(v13,/HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH/);
  assert.match(v14,/CREATE TRIGGER vc_helix_tick_protocol_insertion_v14/);
  assert.doesNotMatch(v14,/CREATE OR REPLACE FUNCTION public\.vc_helix_paper_commit/);
  assert.doesNotMatch(v14,/CREATE OR REPLACE FUNCTION public\.vc_helix_paper_qa_verify_chain/);
  const verifier=read("review/helix/qa-null-safe-protocol-v12.sql");
  assert.match(verifier,/tick\.event_jsonb->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY'/);
  assert.match(verifier,/tick\.event_jsonb->>'action' IS NULL/);
});
