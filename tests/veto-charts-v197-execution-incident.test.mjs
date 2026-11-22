import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sameSpotExecutionQuantity} from "../src/domain/veto-charts-spot-order-state.ts";

const source=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");
const sql=source("../docs/charts-release/sql-proposals/V197_EXCHANGE_INCIDENT_CIRCUIT_BREAKER.sql");
const bridge=source("../src/lib/veto-charts-live-execution.server.ts");
const ui=source("../src/components/charts/veto-charts-live-trading-lab.tsx");
const policy=source("../src/domain/veto-charts-live-policy.ts");

test("V197 compares numeric-equivalent PostgreSQL and provider fills without IEEE-754",()=>{
 for(const [left,right] of [
  ["0.00010000","0.0001"],["0.10000000","0.1"],
  ["0.00000001","0.00000001000000"],["0","0.00000000"],
  ["1.000","1"],["999999999999.00000001","999999999999.00000001000"],
 ]){
  assert.equal(sameSpotExecutionQuantity(left,right),true,left+" vs "+right);
  assert.equal(sameSpotExecutionQuantity(right,left),true,right+" vs "+left);
 }
 for(const [left,right] of [
  ["0.00000001","0.00000002"],["1","1.00000001"],
  [null,"0"],["1e-8","0.00000001"],["NaN","NaN"],
  ["0.00000001","-0.00000001"],
 ]){
  assert.equal(sameSpotExecutionQuantity(left,right),false,String(left)+" vs "+String(right));
 }
});
test("V197 incident reporter is isolated, service-only and pauses the account atomically",()=>{
 assert.match(sql,/create table if not exists public\.vc_live_exchange_incidents/);
 assert.match(sql,/owner_id uuid not null/);
 assert.match(sql,/foreign key\(account_id,owner_id\)/);
 assert.match(sql,/foreign key\(owner_id,client_order_id\)/);
 assert.match(sql,/alter table public\.vc_live_exchange_incidents enable row level security/);
 assert.match(sql,/revoke all on public\.vc_live_exchange_incidents from public,anon,authenticated/);
 assert.match(sql,/security invoker/);
 assert.match(sql,/for update/);
 assert.match(sql,/set status='PAUSED'/);
 assert.match(sql,/vc_live_report_exchange_incident/);
 assert.match(sql,/to service_role/);
});
test("V197 DB blocks both order reservation and dispatch if an incident is unresolved",()=>{
 assert.equal((sql.match(/UNRESOLVED_EXCHANGE_INCIDENT/g)??[]).length,2);
 assert.match(sql,/create or replace function public\.vc_live_reserve_spot_order/);
 assert.match(sql,/create or replace function public\.vc_live_claim_spot_dispatch/);
 assert.match(sql,/where owner_id=p_owner_id and account_id=p_account_id and resolved_at is null/);
});
test("V197 browser cannot silently reactivate a halted connection or erase evidence",()=>{
 assert.match(bridge,/UNRESOLVED_EXCHANGE_INCIDENT/);
 const revokeSql=source("../docs/charts-release/sql-proposals/V199_ATOMIC_EXCHANGE_KEY_REVOCATION.sql");
 assert.match(revokeSql,/UNRESOLVED_INCIDENT_REQUIRES_REVIEW/);
 assert.match(bridge,/vc_live_revoke_exchange_account/);
 assert.match(bridge,/vc_live_exchange_incidents/);
 assert.match(ui,/vc-ex-incident-banner/);
 assert.match(ui,/executionIncidents\.length>0/);
 assert.match(ui,/role="alert"/);
 assert.match(bridge,/haltOnExchangeIncident\(/);
 assert.match(bridge,/vc_live_report_exchange_incident/);
});
test("V197 ambiguous submission always requires reconciliation and no live-money path opens",()=>{
 assert.match(bridge,/if\(ack\.state==="UNKNOWN"\)/);
 assert.match(bridge,/SUBMISSION_UNKNOWN_RECONCILE_FIRST/);
 assert.match(bridge,/INCONSISTENT_TERMINAL_RESULT/);
 assert.match(bridge,/sameSpotExecutionQuantity\(storedFill,status\.executedQuantity\)/);
 assert.match(policy,/VETO_CHARTS_REAL_TRADING_ENABLED/);
  assert.match(policy,/VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED/);
});

test("V197 stale OPEN/UNKNOWN snapshots use persisted execution truth without false incident",()=>{
 assert.match(bridge,/if\(status\.state==="UNKNOWN"\|\|status\.state==="OPEN"\)/);
 assert.match(bridge,/previous==="PARTIALLY_FILLED"&&status\.state==="OPEN"/);
 assert.match(bridge,/PERSISTED_NON_REGRESSING_OBSERVATION/);
 assert.match(bridge,/sameSpotExecutionQuantity\(storedFill,status\.executedQuantity\)/);
 assert.match(bridge,/EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED/);
 assert.match(bridge,/INCIDENT_HALT_UNCONFIRMED/);
});
test("V197 owner-only API serializes unresolved incident summary, not secrets",()=>{
 assert.match(bridge,/\.from\("vc_live_exchange_incidents"\)/);
 assert.match(bridge,/\.select\("account_id,client_order_id,code,occurrences,first_seen,last_seen"\)/);
 assert.match(bridge,/incidents:incidents\.data\?\?\[\]/);
 assert.match(bridge,/\.is\("resolved_at",null\)/);
 assert.match(ui,/executionIncidents\.slice\(0,3\)/);
});

test("V200 emergency fall-back pauses before inserting an unresolved incident",()=>{
 const initial=bridge.indexOf('db().rpc("vc_live_report_exchange_incident"');
 const fallback=bridge.indexOf('db().from("vc_live_exchange_accounts")',initial);
 const insert=bridge.indexOf('db().from("vc_live_exchange_incidents").upsert(',fallback);
 assert.ok(initial>0&&fallback>initial&&insert>fallback);
 assert.match(bridge,/existing\.data\?\.status!=="PAUSED"/);
 assert.match(bridge,/resolved_at:null/);
 assert.match(bridge,/INCIDENT_HALT_UNCONFIRMED/);
});
