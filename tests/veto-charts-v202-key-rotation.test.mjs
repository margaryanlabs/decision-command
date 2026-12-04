import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const sql=read("../docs/charts-release/sql-proposals/V201_ATOMIC_EXCHANGE_KEY_ROTATION_REVIEW_ONLY.sql");
const server=read("../src/lib/veto-charts-live-execution.server.ts");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");

test("V202 credential rotation is one transaction with the account row lock",()=>{
 const lock=sql.indexOf("for update");
 const pending=sql.indexOf("from public.vc_live_order_intents");
 const incident=sql.indexOf("from public.vc_live_exchange_incidents");
 const mutate=sql.indexOf("update public.vc_live_exchange_accounts");
 assert.ok(lock>=0&&pending>lock&&incident>pending&&mutate>incident,
  "Account row must be locked before pending order and incident checks and key replacement");
 assert.match(sql,/o\.state in \('RESERVED','DISPATCHING','ACKNOWLEDGED'/);
 assert.match(sql,/i\.resolved_at is null/);
 assert.match(sql,/a\.credential_fingerprint<>p_expected_fingerprint/);
 assert.match(sql,/a\.updated_at<>p_expected_updated_at/);
 assert.match(sql,/a\.status<>p_expected_status/);
 assert.match(sql,/return 'KEY_ROTATION_BLOCKED_OPEN_ORDERS'/);
 assert.match(sql,/return 'UNRESOLVED_EXCHANGE_INCIDENT'/);
 assert.match(sql,/return 'CONNECTION_CHANGED'/);
 assert.match(sql,/return 'ROTATED'/);
});

test("V202 SQL rotation RPC stays owner-scoped, invoker-only and testnet-only",()=>{
 assert.match(sql,/where owner_id=p_owner_id and id=p_account_id for update/);
 assert.match(sql,/if a\.mode<>'testnet'/);
 assert.match(sql,/security invoker set search_path=''/);
 assert.match(sql,/revoke all on function public\.vc_live_rotate_exchange_credentials/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/to service_role/);
 assert.doesNotMatch(sql,/security definer/i);
});

test("V202 existing-account rotation cannot use optimistic stale CAS or silent fallback",()=>{
 const rotate=server.indexOf("export async function connectChartsExchange");
 const next=server.indexOf("export async function listChartsExchanges",rotate);
 assert.ok(rotate>=0&&next>rotate);
 const body=server.slice(rotate,next);
 assert.match(body,/vc_live_rotate_exchange_credentials/);
 assert.match(body,/p_expected_fingerprint:existing\.data\.credential_fingerprint/);
 assert.match(body,/p_expected_updated_at:existing\.data\.updated_at/);
 assert.match(body,/if\(error\)return \{ok:false,code:"KEY_ROTATION_GATE_UNAVAILABLE"\}/);
 assert.doesNotMatch(body,/\.update\(row\)/);
 assert.match(body,/\.insert\(row\)/);
 assert.match(ui,/KEY_ROTATION_GATE_UNAVAILABLE/);
});

test("V202 real-money release remains closed during credential handling",()=>{
 const policy=read("../src/domain/veto-charts-live-policy.ts");
 const api=read("../src/routes/api.charts-live.ts");
 assert.match(policy,/VETO_CHARTS_REAL_TRADING_ENABLED/);
  assert.match(policy,/VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED/);
 assert.match(api,/LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY/);
 assert.match(api,/LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY/);
});

test("V202 unexpected exchange exception strings never appear in the UI",()=>{
 assert.match(ui,/Object\.prototype\.hasOwnProperty\.call\(RU_ERRORS,candidate\)/);
 assert.match(ui,/code=Object\.prototype\.hasOwnProperty/);
 assert.doesNotMatch(ui,/RU_ERRORS\[code\]\?\?code/);
 assert.match(ui,/SERVICE_UNAVAILABLE/);
});

test("V202 rotation rollback fixture covers all open orders, owner isolation and grants",()=>{
 const fixture=read("../review/charts/v202-credential-rotation-rollback-qa.sql");
 assert.match(fixture,/CREATE TEMP TABLE vc_live_exchange_accounts/);
 assert.match(fixture,/CREATE TEMP TABLE vc_live_order_intents/);
 assert.match(fixture,/CREATE TEMP TABLE vc_live_exchange_incidents/);
 assert.match(fixture,/FOR state_value IN/);
 for(const status of ["RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED"])
  assert.ok(fixture.includes("'"+status+"'"),status);
 assert.match(fixture,/KEY_ROTATION_BLOCKED_OPEN_ORDERS/);
 assert.match(fixture,/UNRESOLVED_EXCHANGE_INCIDENT/);
 assert.match(fixture,/ACCOUNT_NOT_FOUND/);
 assert.match(fixture,/MODE_NOT_CERTIFIED/);
 assert.match(fixture,/CONNECTION_CHANGED/);
 assert.match(fixture,/has_function_privilege\('anon'/);
 assert.match(fixture,/has_function_privilege\('authenticated'/);
 assert.match(fixture,/has_function_privilege\('service_role'/);
 assert.match(fixture,/23 AS checked_cases/);
 assert.match(fixture,/ROLLBACK;\s*$/);
 assert.doesNotMatch(fixture,/COMMIT;/);
});
