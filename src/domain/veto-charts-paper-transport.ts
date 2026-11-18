/**
 * Validation of the Charts-only Paper RPC transport contract.
 *
 * Server RLS authenticates ownership. This checks only the untrusted JSON
 * shape before rendering a Paper run as a verified server record.
 * It never synthesizes or drops fills/ticks to fabricate performance.
 */
type JsonRecord=Record<string,unknown>;
const object=(v:unknown):v is JsonRecord=>
 typeof v==="object"&&v!==null&&!Array.isArray(v);
const text=(v:unknown):v is string=>typeof v==="string"&&v.length>0;
const number=(v:unknown):boolean=>
 (typeof v==="number"&&Number.isFinite(v))||
 (typeof v==="string"&&v.trim().length>0&&Number.isFinite(Number(v)));
const timestamp=(v:unknown):v is string=>
 text(v)&&Number.isFinite(Date.parse(v));
const nonNegative=(v:unknown)=>number(v)&&Number(v)>=0;
const positive=(v:unknown)=>number(v)&&Number(v)>0;
/** Historical runs may omit a decision before their first observed cycle.
 * Malformed objects/arrays must not enter React as displayable text.
 * Keep a small bound to prevent untrusted journal text from bloating UI.
 */
const optionalText=(v:unknown,max:number):boolean=>
 v===null||v===undefined||(typeof v==="string"&&v.length<=max);
// Paper agent IDs are server UUIDs. Preserve the older V129-safe character
// contract; no arbitrary selectors, URL-like IDs or prototype keys.
const runId=(v:unknown):v is string=>
 typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
// Market, strategy and status codes are server-side symbolic identifiers.
// Guarding their lexical form also prevents prototype names from entering
// legacy UI lookup tables that expect a string label, not an object.
const marketSymbol=(v:unknown):v is string=>
 typeof v==="string"&&/^[A-Z0-9._-]{1,24}$/.test(v);
const strategyCode=(v:unknown):v is string=>
 typeof v==="string"&&/^[A-Z][A-Z0-9_]{0,79}$/.test(v);
const statusCode=(v:unknown):v is string=>
 typeof v==="string"&&/^[A-Z_]{2,32}$/.test(v);
const riskCode=(v:unknown):v is string=>
 typeof v==="string"&&/^[a-z][a-z0-9_]{0,31}$/.test(v)&&
 !Object.prototype.hasOwnProperty.call(Object.prototype,v);
// The SQL dashboard/public arena returns ordered, bounded lists. A duplicate
// identity is never a second bot, and must not create ambiguous React keys.
export function hasUniquePaperRunIds(runs:readonly unknown[]):boolean{
 const ids=new Set<string>();
 for(const run of runs){
  if(!object(run)||!runId(run["id"])||ids.has(run["id"]))return false;
  ids.add(run["id"]);
 }
 return true;
}
const uniqueLedgerField=(rows:readonly unknown[],field:"id"|"slot"):boolean=>{
 const seen=new Set<string>();
 for(const row of rows){
  if(!object(row)||!text(row[field])||seen.has(row[field]))return false;
  seen.add(row[field]);
 }
 return true;
};

/** Check the RPC envelope. Missing / malformed `runs` is not an empty account. */
export function isPaperRunsEnvelope(v:unknown,kind:"private"|"public"):v is {runs:unknown[]} {
 // Dashboard includes the mode discriminator, whereas the older public
 // Arena RPC deliberately returns only {runs:[...]}.
 return object(v)&&Array.isArray(v["runs"])&&
  (kind==="private"?v["mode"]==="FORWARD_PAPER":v["mode"]===undefined);
}

/** Check nested ledger rows before React reads fields or charts render prices. */
export function isPaperTransportRun(v:unknown):boolean{
 if(!object(v)||!runId(v["id"])||
  typeof v["public_observer"]!=="boolean"||
  !marketSymbol(v["symbol"])||
  !strategyCode(v["strategy"])||
  !riskCode(v["risk_mode"])||
  !statusCode(v["status"])||
  !optionalText(v["last_decision"],100)||!optionalText(v["last_reason"],3000)||
  !timestamp(v["created_at"])||
  !positive(v["initial"])||!nonNegative(v["cash"])||!nonNegative(v["qty"])||
  !nonNegative(v["equity"])||!nonNegative(v["high_water"])||
  !number(v["realized"])||!number(v["fees"])||
  !(v["last_price"]===null||positive(v["last_price"]))||
  !(v["last_observed_at"]===null||timestamp(v["last_observed_at"]))||
  !Array.isArray(v["fills"])||!Array.isArray(v["ticks"]))return false;
 // The database enforces uniqueness per (run_id,slot), and fills have
 // distinct UUID IDs. A duplicated nested key would conceal an execution
 // in the UI (or confuse keyboard-selected ledger rows).
 if(!uniqueLedgerField(v["fills"],"id")||!uniqueLedgerField(v["ticks"],"slot"))
  return false;
 return v["fills"].every((f:unknown)=>
  object(f)&&runId(f["id"])&&
  (f["action"]==="BUY"||f["action"]==="CLOSE")&&
  timestamp(f["observed_at"])&&timestamp(f["recorded_at"])&&
  typeof f["reason"]==="string"&&f["reason"].length<=3000&&
  positive(f["market_price"])&&positive(f["modeled_price"])&&
  nonNegative(f["notional_usd"])&&nonNegative(f["fee_usd"])&&
  (f["pnl_usd"]===null||number(f["pnl_usd"])))&&
 v["ticks"].every((t:unknown)=>
  object(t)&&text(t["slot"])&&t["slot"].length<=128&&timestamp(t["observed_at"])&&
  timestamp(t["recorded_at"])&&text(t["decision"])&&t["decision"].length<=100&&
  typeof t["reason"]==="string"&&t["reason"].length<=3000&&
  positive(t["market_price"])&&
  nonNegative(t["equity_usd"]));
}
