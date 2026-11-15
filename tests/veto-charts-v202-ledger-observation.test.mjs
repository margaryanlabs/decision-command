import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 isStaleSpotObservation,normalizeSpotIncidentCode,spotLedgerObservationError,
} from "../src/domain/veto-charts-ledger-observation.ts";

const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const bridge=read("../src/lib/veto-charts-live-execution.server.ts");
const migration=read("../docs/charts-release/sql-proposals/V197_EXCHANGE_INCIDENT_CIRCUIT_BREAKER.sql");

test("V202 benign late ACK / no-progress observations do not manufacture incidents",()=>{
 for(const code of ["ACK_REGRESSION","REJECTED_REGRESSION",
  "UNKNOWN_REGRESSION","OPEN_REGRESSION"]){
  assert.equal(isStaleSpotObservation(code),true,code);
  assert.equal(spotLedgerObservationError(code),code);
  assert.equal(normalizeSpotIncidentCode(code),null);
 }
 assert.equal(isStaleSpotObservation("FILL_REGRESSION"),false);
 assert.equal(isStaleSpotObservation("LEDGER_UPDATE_UNAVAILABLE"),false);
});

test("V202 all impossible fill outcomes trigger a V197-compatible account halt",()=>{
 const corruption=[
  "INVALID_EXECUTED_QUANTITY","FILL_REGRESSION","TERMINAL_FILL_CONFLICT",
  "MISSING_FILL_QUANTITY","FILL_QUANTITY_MISMATCH","MISSING_PARTIAL_FILL",
  "PARTIAL_TERMINAL_QUANTITY_MISMATCH","EXCHANGE_ORDER_ID_MISMATCH",
  "VENUE_ORDER_ID_INVALID","ORDER_LOOKUP_AMBIGUOUS",
  "LEDGER_UPDATE_UNAVAILABLE","LEDGER_OBSERVATION_REJECTED",
  "INCONSISTENT_TERMINAL_RESULT","RECONCILIATION_ACCOUNT_MISMATCH",
 ];
 for(const code of corruption){
  const incident=normalizeSpotIncidentCode(code);
  assert.ok(incident,code);
  assert.ok(migration.includes("'"+incident+"'"),"SQL V197 code must be accepted: "+incident);
  assert.equal(spotLedgerObservationError(code),code,code);
 }
 assert.equal(normalizeSpotIncidentCode("VENUE_HTTP_UNAVAILABLE"),null);
 assert.equal(normalizeSpotIncidentCode("QUOTE_STALE_OR_INVALID"),null);
 assert.equal(spotLedgerObservationError("COMPLETELY_UNKNOWN_RPC_RESULT"),
  "LEDGER_OBSERVATION_REJECTED","unknown SQL codes must fail closed");
});

test("V202 submit and reconcile preserve exchange truth while catching ledger incidents",()=>{
 assert.match(bridge,/spotLedgerObservationError\(data\)/);
 assert.match(bridge,/const incidentCode=normalizeSpotIncidentCode\(message\)/);
 assert.match(bridge,/if\(isStaleSpotObservation\(message\)\)/);
 assert.match(bridge,/source:"PERSISTED_NON_REGRESSING_OBSERVATION"/);
 assert.match(bridge,/previous==="PARTIALLY_FILLED"&&status\.state==="UNKNOWN"/);
 assert.match(bridge,/account\.venue!==order\.venue\|\|account\.mode!==order\.mode/);
 assert.match(bridge,/RECONCILIATION_ACCOUNT_MISMATCH/);
 assert.match(bridge,/LEDGER_UPDATE_UNAVAILABLE/);
 // No extra exchange submission site can appear in a recovery path.
 assert.equal(bridge.match(/await submitSpotIocLimit\(/g)?.length,1);
 const recovery=bridge.slice(bridge.indexOf("export async function reconcileChartsSpotIntent("));
 assert.doesNotMatch(recovery,/submitSpotIocLimit\(/);
});
