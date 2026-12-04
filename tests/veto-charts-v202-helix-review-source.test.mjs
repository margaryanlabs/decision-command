import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");

const nullSafe=read("../review/helix/qa-null-safe-protocol-v12.sql");
const independent=read("../review/helix/qa-independent-tick-protocol-trigger-v14.sql");
const idempotence=read("../review/helix/qa-exact-paper-idempotence-v14.sql");
const adversarial=read("../review/helix/qa-null-safe-adversarial-smoke-v12.sql");
const worker=read("../supabase/functions/veto-helix-paper-worker/index.ts");
const live=read("../src/domain/veto-charts-live-policy.ts");

test("V202 HELIX Paper commit review SQL rejects missing identity and immutable state",()=>{
 assert.match(nullSafe,/p_event->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY'/);
 assert.match(nullSafe,/p_event->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1'/);
 assert.match(nullSafe,/p_next_state->>'ownerId' IS DISTINCT FROM r\.owner_user_id::text/);
 assert.match(nullSafe,/p_next_state->>'runId' IS DISTINCT FROM r\.id::text/);
 assert.match(nullSafe,/UNAUTHORIZED_HELIX_PROTOCOL/);
 assert.match(nullSafe,/security invoker/i);
 assert.doesNotMatch(nullSafe,/SECURITY DEFINER/i);
});

test("V202 independent QA tick trigger prevents null-mode and forged owner receipts",()=>{
 assert.match(independent,/NEW\.event_jsonb->>'mode' IS DISTINCT FROM 'FORWARD_PAPER_ONLY'/);
 assert.match(independent,/NEW\.event_jsonb->>'protocol' IS DISTINCT FROM 'HELIX_PAPER_V1'/);
 assert.match(independent,/NEW\.state_after_jsonb->>'ownerId' IS DISTINCT FROM v_owner::text/);
 assert.match(independent,/HELIX_QA_TICK_PROTOCOL_NULL_OR_MISMATCH/);
 assert.match(independent,/security invoker/i);
 assert.doesNotMatch(independent,/SECURITY DEFINER/i);
});

test("V202 exact Paper idempotence QA refuses roll-over accounting forgery",()=>{
 assert.match(idempotence,/vc_helix_paper_commit/);
 assert.match(idempotence,/HELIX_QA_INTRADAY_RISK_RESET_FORBIDDEN/);
 assert.match(idempotence,/HELIX_QA_DAY_ROLLOVER_EQUITY_MISMATCH/);
 assert.match(idempotence,/IS DISTINCT FROM/);
 assert.match(idempotence,/SECURITY INVOKER/i);
 assert.doesNotMatch(idempotence,/SECURITY DEFINER/i);
});

test("V202 HELIX adversarial review is rollback-only and all funding gates stay OFF",()=>{
 assert.match(adversarial,/ROLLBACK;\s*$/);
 assert.match(adversarial,/V12_NULL_OWNER_ID_UNEXPECTEDLY_ACCEPTED/);
 assert.match(adversarial,/V12_NULL_MODE_UNEXPECTEDLY_ACCEPTED/);
 assert.match(adversarial,/V12_NULL_PROTOCOL_UNEXPECTEDLY_ACCEPTED/);
 assert.match(worker,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
 assert.match(live,/managedLiveTradingHostEnabled\(market:/);
 assert.match(live,/VETO_CHARTS_REAL_TRADING_ENABLED/);
 assert.match(live,/VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED/);
 assert.match(live,/VETO_CHARTS_FUTURES_AUTOMATION_ENABLED/);
});
