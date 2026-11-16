import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=(name)=>readFileSync(name,"utf8");

test("HELIX SQL v14 only ACKs exact Paper receipt/state/quote-time replays",()=>{
  const sql=source("review/helix/qa-exact-paper-idempotence-v14.sql");
  assert.match(sql,/old_event\.source_sha256=p_source_sha256/);
  assert.match(sql,/old_event\.captured_at=p_capture_at/);
  assert.match(sql,/old_event\.exchange_at=p_exchange_at/);
  assert.match(sql,/old_event\.event_jsonb IS NOT DISTINCT FROM p_event/);
  assert.match(sql,/old_event\.state_after_jsonb IS NOT DISTINCT FROM p_next_state/);
  assert.match(sql,/RAISE EXCEPTION 'HELIX_SEQUENCE_CONFLICT'/);
  assert.match(sql,/HELIX_MANDATE_ENTRY_RISK_EXCEEDED/);
  assert.match(sql,/HELIX_MANDATE_DAILY_TRADE_CAP/);
  assert.doesNotMatch(sql,/cron\.schedule|vc_billing_orders|veto_chart_paper_agents|zomtqhwbkzvgbaxfzxvs/);
});
test("HELIX v14 uses real UTC day, immutable same-day baseline and monotonic equity peak",()=>{
  const sql=source("review/helix/qa-exact-paper-idempotence-v14.sql");
  assert.match(sql,/extract\(epoch FROM p_capture_at\)\/86400/);
  assert.match(sql,/p_next_state->>'dayUtc'\)::bigint IS DISTINCT FROM v_next_day/);
  assert.match(sql,/v_new_high \+ 0\.0001 < v_old_high/);
  assert.match(sql,/p_next_state->'open' IS NOT DISTINCT FROM 'null'::jsonb/);
  assert.match(sql,/HELIX_QA_INTRADAY_RISK_RESET_FORBIDDEN/);
  assert.match(sql,/HELIX_QA_ROLLOVER_MARK_SOURCE_MISSING/);
  assert.match(sql,/HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH/);
  assert.match(sql,/v_exit_price:=[\s\S]{0,180}0\.9997/);
  assert.match(sql,/v_marked_equity/);
  assert.match(sql,/0\.0007/);
});
test("HELIX v13 forgery QA creates three owner-separated synthetic runs, rolls back",()=>{
  const fixture=source("review/helix/qa-risk-accounting-forgery-smoke-v13.sql");
  assert.match(fixture,/BEGIN;/);
  assert.match(fixture,/ROLLBACK;\s*$/);
  assert.doesNotMatch(fixture,/\bCOMMIT;/);
  for(const s of [
    "QA_INTRADAY_FORGERY_NOT_REJECTED",
    "QA_PEAK_DECREASE_NOT_REJECTED",
    "QA_FORGED_UTC_DAY_NOT_REJECTED",
    "QA_FLAT_ROLLOVER_FORGED",
    "QA_OPEN_MARK_ROLLOVER_FORGED",
    "QA_ROLLOVER_MISSING_QUOTE_ALLOWED",
    "QA_VALID_WAIT_BLOCKED",
    "QA_VALID_FLAT_ROLLOVER_BLOCKED",
    "QA_VALID_MARK_ROLLOVER_BLOCKED"
  ])assert.ok(fixture.includes(s),s);
  for(const owner of ["141","142","143"])
    assert.ok(fixture.includes("90000000-0000-4000-8000-000000000"+owner),owner);
});
test("HELIX v14 replay QA rejects fake events, state and exchange timestamp",()=>{
  const fixture=source("review/helix/qa-transactional-smoke.sql");
  assert.match(fixture,/HELIX_DUPLICATE_NOT_REJECTED/);
  assert.match(fixture,/QA_CHANGED_EVENT_NOT_REJECTED/);
  assert.match(fixture,/QA_CHANGED_STATE_NOT_REJECTED/);
  assert.match(fixture,/QA_CHANGED_EXCHANGE_CLOCK_NOT_REJECTED/);
  assert.match(fixture,/FORGED_WAIT_REASON/);
  assert.match(fixture,/ROLLBACK;\s*$/);
});
