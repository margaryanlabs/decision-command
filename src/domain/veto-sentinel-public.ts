/**
 * Public market-only V57 source receipts.
 * A persisted market event is history; ONLY a fresh independent heartbeat
 * can attest that the server is currently observing an L2 feed.
 * Neither grants decision authority or verifies a user's Watch registration.
 */
export type SentinelStatus="OBSERVING"|"DEGRADED"|"UNAVAILABLE";
export type SentinelReceipt={
  status:SentinelStatus;symbol:string;sourceAt:number|null;checkedAt:number|null;
};
export type SentinelPublicEvent={
  id:string;symbol:string;kind:"LARGE_PRINT"|"SUSTAINED_BOOK_IMBALANCE";
  side:"B"|"A";price:number;quoteNotional:number;sourceTime:number;observedAt:number;
};
const symbols=new Set(["BTC","ETH","SOL"]);
const isObj=(x:unknown):x is Record<string,unknown> =>
  x!==null&&typeof x==="object"&&!Array.isArray(x);
const date=(value:unknown):number|null=>{
  if(typeof value!=="string"||value.length>45)return null;
  const t=Date.parse(value);
  return Number.isFinite(t)&&t>0?t:null;
};
export function parseSentinelReceipt(input:unknown,symbol:string,now:number):SentinelReceipt{
  const empty:SentinelReceipt={symbol,status:"UNAVAILABLE",checkedAt:null,sourceAt:null};
  if(!symbols.has(symbol)||!Number.isFinite(now)||!isObj(input)||
    input["symbol"]!==symbol||input["venue"]!=="Hyperliquid"||
    input["source_channel"]!=="L2_BOOK"||
    input["source_rule"]!=="FRESH_EXCHANGE_L2_TIME_ONLY"||
    input["trading_authorized"]!==false)return empty;
  const checkedAt=date(input["checked_at"]),sourceAt=date(input["last_message_at"]);
  const state=input["state"];
  if(!checkedAt||checkedAt>now+1_000||now-checkedAt>25_000||
    state!=="OBSERVING")return { ...empty,checkedAt,sourceAt };
  const fresh=sourceAt!==null&&sourceAt<=now+1_000&&now-sourceAt<=20_000 &&
    sourceAt<=checkedAt+1_000;
  return {symbol,checkedAt,sourceAt,status:fresh?"OBSERVING":"DEGRADED"};
}
export function parseSentinelPublicEvents(input:unknown,symbol:string,now:number):SentinelPublicEvent[]{
  if(!symbols.has(symbol)||!Array.isArray(input)||input.length>15||
    !Number.isFinite(now))return [];
  const result:SentinelPublicEvent[]=[],ids=new Set<string>();
  for(const raw of input){
    if(!isObj(raw)||raw["symbol"]!==symbol||raw["venue"]!=="Hyperliquid"||
      !["B","A"].includes(raw["side"] as string)||
      !["LARGE_PRINT","SUSTAINED_BOOK_IMBALANCE"].includes(raw["kind"] as string)||
      typeof raw["event_id"]!=="string"||!/^[0-9a-f]{64}$/.test(raw["event_id"])||
      ids.has(raw["event_id"]))return [];
    ids.add(raw["event_id"]);
    const price=Number(raw["price"]),quote=Number(raw["quote_notional"]);
    const observedAt=date(raw["observed_at"]),sourceTime=date(raw["source_time"]);
    if(!Number.isFinite(price)||price<=0||!Number.isFinite(quote)||quote<100_000||
      !sourceTime||!observedAt||observedAt>now+1_000||
      now-observedAt>30*86_400_000||
      sourceTime>observedAt+1_000||observedAt-sourceTime>8_000)return [];
    result.push({
      id:raw["event_id"],symbol,kind:raw["kind"] as SentinelPublicEvent["kind"],
      side:raw["side"] as "B"|"A",price,quoteNotional:quote,
      observedAt,sourceTime,
    });
  }
  result.sort((a,b)=>b.observedAt-a.observedAt);
  return result;
}
