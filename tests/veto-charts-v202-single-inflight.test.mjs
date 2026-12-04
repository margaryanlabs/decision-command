import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");

const sql=read("../docs/charts-release/sql-proposals/V202_OWNER_SINGLE_INFLIGHT_SPOT_RESERVATION_REVIEW_ONLY.sql");
const server=read("../src/lib/veto-charts-live-execution.server.ts");
const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");
const policy=read("../src/domain/veto-charts-live-policy.ts");

test("V202 owner-wide SQL reservation checks unsettled orders inside an owner lock",()=>{
 const advisory=sql.indexOf("pg_advisory_xact_lock(");
 const row=sql.indexOf("where id=p_account_id and owner_id=p_owner_id for update;");
 const pending=sql.indexOf("and mode='testnet'");
 const reserve=sql.indexOf("insert into public.vc_live_order_intents");
 assert.ok(advisory>=0&&row>advisory&&pending>row&&reserve>pending,
  "Serialization, row lock and pending check MUST precede insertion");
 assert.match(sql,/where owner_id=p_owner_id and mode='testnet'/);
 assert.match(sql,/and state in \([\s\S]*?'RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN'/);
 assert.match(sql,/return 'PENDING_ORDER_RECONCILIATION_REQUIRED'/);
 assert.match(sql,/from public\.vc_live_exchange_incidents[\s\S]*?resolved_at is null/);
 assert.match(sql,/return 'UNRESOLVED_EXCHANGE_INCIDENT'/);
});

test("V202 reservation is TESTNET-only and role-restricted without RLS bypass",()=>{
 assert.match(sql,/if a\.mode<>'testnet' or a\.status<>'TESTNET_ACTIVE'/);
 assert.match(sql,/language plpgsql security invoker set search_path=''/);
 assert.match(sql,/revoke all on function public\.vc_live_reserve_spot_order_v202/);
 assert.match(sql,/from public,anon,authenticated/);
 assert.match(sql,/to service_role/);
 assert.doesNotMatch(sql,/security definer/i);
 assert.match(policy,/VETO_CHARTS_REAL_TRADING_ENABLED/);
  assert.match(policy,/VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED/);
});

test("V202 server never falls back to legacy reservation when safety RPC is missing",()=>{
 const submit=server.slice(server.indexOf("export async function submitChartsSpotIntent("),
  server.indexOf("async function haltOnExchangeIncident("));
 assert.match(submit,/db\(\)\.rpc\("vc_live_reserve_spot_order_v202"/);
 assert.doesNotMatch(submit,/db\(\)\.rpc\("vc_live_reserve_spot_order"/);
 assert.match(submit,/error\?"PENDING_ORDER_GATE_UNAVAILABLE"/);
 assert.match(ui,/PENDING_ORDER_GATE_UNAVAILABLE/);
 assert.match(ui,/PENDING_ORDER_RECONCILIATION_REQUIRED/);
 assert.equal((submit.match(/await submitSpotIocLimit\(/g)??[]).length,1,
  "A recovery gate must never retry an order to a venue");
});

test("V202 one-inflight safety lock is owner-wide, not per venue or session",()=>{
 const pending=sql.slice(sql.indexOf("The testnet safety invariant:"),
  sql.indexOf("select coalesce(sum(reserved_notional_usdt)"));
 assert.match(pending,/where owner_id=p_owner_id and mode='testnet'/);
 assert.doesNotMatch(pending,/account_id=p_account_id/);
 assert.match(sql,/hashtext\('vc_live:'\|\|p_owner_id::text\)/);
 assert.match(sql,/DAILY_LIMIT/);
 assert.match(sql,/COOLDOWN/);
 assert.match(sql,/on conflict\(owner_id,client_order_id\) do nothing/);
});

test("V202 QA fixture is reproducible, role-restricted and explicitly rollback-only",()=>{
 const fixture=read("../review/charts/v202-owner-single-inflight-rollback-qa.sql");
 assert.match(fixture,/CREATE TEMP TABLE vc_live_exchange_accounts/);
 assert.match(fixture,/CREATE TEMP TABLE vc_live_order_intents/);
 assert.match(fixture,/CREATE TEMP TABLE vc_live_exchange_incidents/);
 assert.match(fixture,/REVOKE ALL ON FUNCTION pg_temp\.vc_live_reserve_spot_order_v202/);
 assert.match(fixture,/GRANT EXECUTE ON FUNCTION pg_temp\.vc_live_reserve_spot_order_v202/);
 assert.match(fixture,/has_function_privilege\('anon'/);
 assert.match(fixture,/has_function_privilege\('authenticated'/);
 assert.match(fixture,/has_function_privilege\('service_role'/);
 assert.match(fixture,/23 AS checked_cases/);
 assert.match(fixture,/ROLLBACK;\s*$/);
 assert.doesNotMatch(fixture,/DROP TABLE public\.|CREATE TABLE public\.|COMMIT;/);
});
