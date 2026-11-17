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

/** Check the RPC envelope. Missing / malformed `runs` is not an empty account. */
export function isPaperRunsEnvelope(v:unknown,kind:"private"|"public"):v is {runs:unknown[]} {
 // Dashboard includes the mode discriminator, whereas the older public
 // Arena RPC deliberately returns only {runs:[...]}.
 return object(v)&&Array.isArray(v.runs)&&
  (kind==="private"?v.mode==="FORWARD_PAPER":v.mode===undefined);
}

/** Check nested ledger rows before React reads fields or charts render prices. */
export function isPaperTransportRun(v:unknown):boolean{
 if(!object(v)||!text(v.id)||typeof v.public_observer!=="boolean"||
  !text(v.symbol)||!text(v.strategy)||!text(v.risk_mode)||
  !text(v.status)||!timestamp(v.created_at)||
  !positive(v.initial)||!nonNegative(v.cash)||!nonNegative(v.qty)||
  !nonNegative(v.equity)||!nonNegative(v.high_water)||
  !number(v.realized)||!number(v.fees)||
  !(v.last_price===null||positive(v.last_price))||
  !(v.last_observed_at===null||timestamp(v.last_observed_at))||
  !Array.isArray(v.fills)||!Array.isArray(v.ticks))return false;
 return v.fills.every((f:unknown)=>
  object(f)&&text(f.id)&&(f.action==="BUY"||f.action==="CLOSE")&&
  timestamp(f.observed_at)&&timestamp(f.recorded_at)&&
  typeof f.reason==="string"&&
  positive(f.market_price)&&positive(f.modeled_price)&&
  nonNegative(f.notional_usd)&&nonNegative(f.fee_usd)&&
  (f.pnl_usd===null||number(f.pnl_usd)))&&
 v.ticks.every((t:unknown)=>
  object(t)&&text(t.slot)&&timestamp(t.observed_at)&&
  timestamp(t.recorded_at)&&text(t.decision)&&
  typeof t.reason==="string"&&positive(t.market_price)&&
  nonNegative(t.equity_usd));
}
