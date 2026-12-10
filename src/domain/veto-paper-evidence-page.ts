/** Fail closed on damaged or ambiguous read-only Paper evidence pages.
 * The server emits ascending sampled equity and strictly descending unique fill slots.
 * This is structural validation, not an external attestation or a trading permission.
 */
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const timestamp=(v:unknown)=>typeof v==="string"?Date.parse(v):NaN;
const count=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;
export function validPaperEvidencePage(value:unknown):boolean{
 if(!object(value))return false;
 const samples=value["equity_samples"],fills=value["fills"],ticks=value["tick_count"],total=value["full_fill_count"],
  closed=value["full_closed_count"],profitable=value["full_profitable_closed_count"],symbol=value["symbol"];
 if(!Array.isArray(samples)||!Array.isArray(fills)||!count(ticks)||!count(total)||!count(closed)||!count(profitable)||
    profitable>closed||closed>total||samples.length>ticks||samples.length>122||fills.length>total||fills.length>40||
    typeof symbol!=="string"||!symbol)return false;
 let previous=-Infinity;
 for(const sample of samples){
  if(!object(sample))return false;
  const at=timestamp(sample["at"]),equity=sample["equity"];
  if(!Number.isFinite(at)||at<=previous||!numeric(equity)||equity<0)return false;
  previous=at;
 }
 previous=Infinity;
 const ids=new Set<string>();
 for(const fill of fills){
  if(!object(fill))return false;
  const id=fill["id"],slot=timestamp(fill["slot"]),recorded=timestamp(fill["recorded_at"]);
  const modeled=fill["modeled_price"],market=fill["market_price"],notional=fill["notional_usd"],fee=fill["fee_usd"];
  if(typeof id!=="string"||!id||ids.has(id)||!Number.isFinite(slot)||slot>=previous||
     !Number.isFinite(recorded)||fill["symbol"]!==symbol||
     (fill["action"]!=="BUY"&&fill["action"]!=="CLOSE")||
     !numeric(modeled)||modeled<=0||!numeric(market)||market<=0||
     !numeric(notional)||notional<0||!numeric(fee)||fee<0||!numeric(fill["pnl_usd"])||
     typeof fill["reason"]!=="string")return false;
  previous=slot;ids.add(id);
 }
 if(value["has_more"]===true)return fills.length>0&&timestamp(value["next_before"])===previous;
 return value["has_more"]===false&&value["next_before"]===null;
}
