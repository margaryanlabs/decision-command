/** Read-only validation of the existing owner-scoped decision-Paper RPC.
 * Never constructs a link from a local chart scenario or matching ticker. */
export type DecisionPaperOutcome = {
 run_id:string;strategy:"MOMENTUM"|"BREAKOUT";
 status:"RUNNING"|"PAUSED"|"RISK_HALTED"|"ERROR";observed_at:string|null;
 fills:number;closed_fills:number;realized_usd:number;fees_usd:number;
};

export function parseDecisionPaperOutcome(value:unknown,anchor:string,symbol:string):DecisionPaperOutcome|null{
 if(!/^v175-[a-f0-9]{64}$/.test(anchor)||!["BTC","ETH"].includes(symbol)||
    !value||typeof value!=="object"||Array.isArray(value))return null;
 const row=value as Record<string,unknown>;
 const run=row["run_id"],strategy=row["strategy"],status=row["status"],observed=row["observed_at"];
 const fills=row["fills"],closed=row["closed_fills"],realized=row["realized_usd"],fees=row["fees_usd"];
 if(row["mode"]!=="FORWARD_PAPER"||row["anchor_id"]!==anchor||row["symbol"]!==symbol||
   typeof run!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(run)||
   (strategy!=="MOMENTUM"&&strategy!=="BREAKOUT")||
   (status!=="RUNNING"&&status!=="PAUSED"&&status!=="RISK_HALTED"&&status!=="ERROR")||
   !(observed===null||(typeof observed==="string"&&Number.isFinite(Date.parse(observed))))||
   typeof fills!=="number"||!Number.isSafeInteger(fills)||fills<0||
   typeof closed!=="number"||!Number.isSafeInteger(closed)||closed<0||closed>fills||
   typeof realized!=="number"||!Number.isFinite(realized)||
   typeof fees!=="number"||!Number.isFinite(fees)||fees<0)return null;
 return {run_id:run,strategy,status,observed_at:observed,fills,closed_fills:closed,realized_usd:realized,fees_usd:fees};
}
