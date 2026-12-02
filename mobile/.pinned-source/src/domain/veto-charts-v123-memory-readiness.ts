/**
 * VETO V123 — bounded, non-disclosing storage-preflight error classifier.
 *
 * The ONLY recognized migration gap is a known PostgREST "table not found"
 * response for the two audited prospective-memory tables. Never parse
 * arbitrary SQL, leak backend error texts, or treat a transient 404 alone as
 * proof that a migration is missing.
 */
export const VETO_MEMORY_READINESS_VERSION="veto-chart-memory-readiness/1.0" as const;
export type MemoryStoreFailure="STORE_UNAVAILABLE"|"MEMORY_SCHEMA_NOT_APPLIED";
const REST_TABLES=new Set([
 "veto_chart_prospective_receipts",
 "veto_chart_prospective_outcomes",
]);
export function classifyMemoryStoreFailure(
 path:unknown,status:unknown,postgrestCode:unknown,
):MemoryStoreFailure{
 if(typeof path!=="string"||typeof status!=="number"||
   typeof postgrestCode!=="string")return "STORE_UNAVAILABLE";
 const table=path.split("?",1)[0]??"";
 if(status!==404||!REST_TABLES.has(table))return "STORE_UNAVAILABLE";
 if(postgrestCode==="PGRST205"||postgrestCode==="42P01")
  return "MEMORY_SCHEMA_NOT_APPLIED";
 return "STORE_UNAVAILABLE";
}
export function publicMemoryFailureCode(
 internal:unknown,
):"MEMORY_NOT_READY"|"MEMORY_UNAVAILABLE"{
 if(internal==="MEMORY_SCHEMA_NOT_APPLIED"||internal==="NOT_CONFIGURED")
  return "MEMORY_NOT_READY";
 return "MEMORY_UNAVAILABLE";
}
