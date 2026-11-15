/**
 * VETO Charts — fail-closed exchange observation classifier (V202).
 *
 * PostgreSQL V195 distinguishes benign stale observations from corrupted
 * fills/identities. V197 incident RPC only accepts eight enumerated codes.
 * Map newly recognized provider/ledger errors into the EXISTING V197 enum;
 * never submit unknown codes that would fail the emergency pause RPC.
 */
const STALE_OBSERVATIONS=new Set([
 "ACK_REGRESSION","REJECTED_REGRESSION",
 "UNKNOWN_REGRESSION","OPEN_REGRESSION",
]);

const FILL_INTEGRITY_ERRORS=new Set([
 "MISSING_FILL_QUANTITY","FILL_QUANTITY_MISMATCH",
 "MISSING_PARTIAL_FILL","PARTIAL_TERMINAL_QUANTITY_MISMATCH",
]);

const LEGACY_INCIDENT_CODES=new Set([
 "ORDER_ID_MISMATCH","EXCHANGE_ORDER_ID_MISMATCH",
 "INVALID_EXECUTED_QUANTITY","FILL_REGRESSION",
 "LEDGER_OBSERVATION_REJECTED","TERMINAL_FILL_CONFLICT",
 "INCONSISTENT_TERMINAL_RESULT","RECONCILIATION_ACCOUNT_MISMATCH",
]);

export type VetoSpotIncidentCode=
 |"ORDER_ID_MISMATCH"|"EXCHANGE_ORDER_ID_MISMATCH"
 |"INVALID_EXECUTED_QUANTITY"|"FILL_REGRESSION"
 |"LEDGER_OBSERVATION_REJECTED"|"TERMINAL_FILL_CONFLICT"
 |"INCONSISTENT_TERMINAL_RESULT"|"RECONCILIATION_ACCOUNT_MISMATCH";

export function isStaleSpotObservation(value:unknown):value is string{
 return typeof value==="string"&&STALE_OBSERVATIONS.has(value);
}

export function normalizeSpotIncidentCode(value:unknown):VetoSpotIncidentCode|null{
 if(typeof value!=="string")return null;
 // Values accepted verbatim by the already-installed V197 constraint/RPC.
 if(LEGACY_INCIDENT_CODES.has(value))return value as VetoSpotIncidentCode;
 // Provider-side order identity ambiguity must halt new dispatch.
 if(value==="ORDER_LOOKUP_AMBIGUOUS")return "ORDER_ID_MISMATCH";
 if(value==="VENUE_ORDER_ID_INVALID")return "EXCHANGE_ORDER_ID_MISMATCH";
 // Any claim of impossible fill accounting is a safety incident, but V197
 // does not yet have a dedicated SQL enum code: preserve DB compatibility.
 if(FILL_INTEGRITY_ERRORS.has(value)||value==="LEDGER_UPDATE_UNAVAILABLE")
  return "LEDGER_OBSERVATION_REJECTED";
 return null;
}

export function spotLedgerObservationError(value:unknown):string{
 if(isStaleSpotObservation(value))return value;
 if(typeof value==="string"&&normalizeSpotIncidentCode(value)!==null)
  return value;
 // Unknown RPC result is NOT safe: fail closed to the V197 generic code.
 return "LEDGER_OBSERVATION_REJECTED";
}
