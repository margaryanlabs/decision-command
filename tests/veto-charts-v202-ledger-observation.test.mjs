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

test("V202 stale reconciliation catch never references try-scoped provider status",()=>{
 const reconcile=bridge.slice(bridge.indexOf("export async function reconcileChartsSpotIntent("));
 const recover=reconcile.indexOf("const saved=await db().from");
 const terminal=reconcile.indexOf("const incidentCode=normalizeSpotIncidentCode(message)",recover);
 assert.ok(recover>0&&terminal>recover);
 const caught=reconcile.slice(recover,terminal);
 assert.doesNotMatch(caught,/\.\.\.status\b/,
  "A block-scoped provider status cannot be referenced inside the catch block");
 assert.match(caught,/venue:order\.venue,clientOrderId/);
 assert.match(caught,/state:String\(saved\.data\.state\)/);
 assert.match(caught,/source:"PERSISTED_NON_REGRESSING_OBSERVATION"/);
});

test("V202 terminal ledger receipt takes precedence over later submit ACK",()=>{
 const submit=bridge.slice(bridge.indexOf("export async function submitChartsSpotIntent("),
  bridge.indexOf("async function haltOnExchangeIncident("));
 const receipt=submit.indexOf("const receipt=await recordState(");
 const terminal=submit.indexOf('if(receipt==="ALREADY_TERMINAL")');
 const accepted=submit.indexOf('return {ok:ack.state==="ACCEPTED_NOT_FILLED"');
 assert.ok(receipt>=0&&terminal>receipt&&accepted>terminal);
 assert.match(submit.slice(terminal,accepted),/SUBMISSION_UNKNOWN_RECONCILE_FIRST/);
 assert.equal((submit.match(/await submitSpotIocLimit\(/g)??[]).length,1,
  "Exactly one immutable exchange POST per server submission");
});

test("V202 stale OPEN/UNKNOWN must not conceal immutable order identity mismatch",()=>{
 const reconcile=bridge.slice(bridge.indexOf("export async function reconcileChartsSpotIntent("));
 const entry=reconcile.indexOf('if(status.state==="UNKNOWN"||status.state==="OPEN")');
 const guard=reconcile.indexOf('String(prior.data.exchange_order_id)!==status.exchangeOrderId',entry);
 const early=reconcile.indexOf('source:"PERSISTED_NON_REGRESSING_OBSERVATION"',entry);
 assert.ok(entry>0&&guard>entry&&early>guard,
  "Provider ID mismatch must be handled before any benign stale-cache return");
 assert.match(reconcile.slice(guard,early),/haltOnExchangeIncident\(/);
 assert.match(reconcile.slice(guard,early),/EXCHANGE_ORDER_ID_MISMATCH/);
});

test("V202 unsent guard failures are never falsely reported as released",()=>{
 const submit=bridge.slice(bridge.indexOf("export async function submitChartsSpotIntent("),
  bridge.indexOf("async function haltOnExchangeIncident("));
 const helper=bridge.slice(bridge.indexOf("async function closeUnsentSpotReservation("),
  bridge.indexOf("/** Reserve a durable unique ID BEFORE touching exchange."));
 assert.match(helper,/recordState\(ownerId,clientOrderId,"REJECTED"\)===\s*"UPDATED"/);
 assert.match(helper,/catch\{return false;\}/);
 assert.equal((submit.match(/closeUnsentSpotReservation\(ownerId,intent\.clientOrderId\)/g)||[]).length,3,
  "Quote, pause-claim and preflight-expiry must confirm ledger release");
 assert.equal((submit.match(/"RESERVATION_RELEASE_UNCONFIRMED"/g)||[]).length,3);
 assert.doesNotMatch(submit,/try\{await recordState\(ownerId,intent\.clientOrderId,"REJECTED"\);\}catch\{\}/,
  "a failed ledger write must not be silently discarded");
 assert.match(submit,/clientOrderId:intent\.clientOrderId\} as const/);
});

test("V202 reconciliation UX distinguishes exchange truth from persisted or unsent ledger data",()=>{
 const ui=read("../src/components/charts/veto-charts-live-trading-lab.tsx");
 assert.match(ui,/RESERVATION_RELEASE_UNCONFIRMED/);
 assert.match(ui,/r\.source==="NEVER_DISPATCHED_LOCALLY"/);
 assert.match(ui,/r\.source==="PERSISTED_NON_REGRESSING_OBSERVATION"/);
 assert.match(ui,/r\.source==="PERSISTED_TERMINAL_OBSERVATION"/);
 assert.match(ui,/r\.status\?\.state==="UNKNOWN"/);
 assert.doesNotMatch(ui,/Статус получен напрямую от биржи/);
});
