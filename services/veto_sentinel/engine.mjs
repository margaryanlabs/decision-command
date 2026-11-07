/**
 * VETO Sentinel V57 — one venue, exact-symbol real-time observation.
 * Pure deterministic ingestion. NEVER creates BUY/SELL or an order.
 * The runner owns its independent 24/7 WebSocket, not a browser tab.
 */
import {createHash} from "node:crypto";

export const SENTINEL_SYMBOLS=Object.freeze(["BTC","ETH","SOL"]);
export const MIN_PRINT_USD=100_000;
export const MIN_BOOK_USD=250_000;
const MAX_TRADE_DELAY_MS=5_000;
const MAX_BOOK_DELAY_MS=8_000;
const MAX_FUTURE_SKEW_MS=1_000;
const PRINT_WINDOW_MS=30_000;
const PRINT_COOLDOWN_MS=60_000;
const BOOK_COOLDOWN_MS=90_000;
const number=(v)=>typeof v==="number"||typeof v==="string"&&v.length>0?
  Number(v):NaN;
const isObj=(v)=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const validTime=(time,now,age)=>Number.isSafeInteger(time)&&time>0&&
  time<=now+MAX_FUTURE_SKEW_MS&&now-time>=-MAX_FUTURE_SKEW_MS&&now-time<=age;
const hash=(s)=>createHash("sha256").update(s).digest("hex");
const priceAndSize=(v)=>{
 const price=number(v?.px),size=number(v?.sz);
 return Number.isFinite(price)&&price>0&&Number.isFinite(size)&&size>0&&
   price<=1e9&&size<=1e13?{price,size}:null;
};

export function parseSentinelTrade(raw,symbol,now){
 if(!SENTINEL_SYMBOLS.includes(symbol)||!isObj(raw)||raw.coin!==symbol||
   !["B","A"].includes(raw.side)||!validTime(raw.time,now,MAX_TRADE_DELAY_MS))
   return null;
 const p=priceAndSize(raw);
 if(!p||!Number.isSafeInteger(raw.tid)||raw.tid<0) return null;
 const notional=p.price*p.size;
 if(!Number.isFinite(notional)||notional<MIN_PRINT_USD||notional>1e15)return null;
 return {
  event_id:hash("VETO_SENTINEL:V57:PRINT:"+symbol+":"+raw.time+":"+raw.tid),
  venue:"Hyperliquid",symbol,kind:"LARGE_PRINT",side:raw.side,
  price:p.price,quote_notional:Math.round(notional*100)/100,
  source_time:new Date(raw.time).toISOString(),
  observed_at:new Date(now).toISOString(),
  message_code:"LARGE_EXECUTED_TRADE",
 };
}
export function parseSentinelBook(raw,symbol,now){
 if(!SENTINEL_SYMBOLS.includes(symbol)||!isObj(raw)||raw.coin!==symbol||
   !validTime(raw.time,now,MAX_BOOK_DELAY_MS)||!Array.isArray(raw.levels)||
   raw.levels.length!==2)return null;
 const [bids,asks]=raw.levels;
 if(!Array.isArray(bids)||!Array.isArray(asks)||!bids.length||!asks.length||
   bids.length>20||asks.length>20)return null;
 const evalSide=(levels,desc)=>{
  let prev=desc?Infinity:0,sum=0;
  for(const level of levels){
   const p=priceAndSize(level);
   if(!p || (desc?p.price>=prev:p.price<=prev))return null;
   prev=p.price;sum+=p.price*p.size;
  }
  return Number.isFinite(sum)?{best:number(levels[0]?.px),notional:sum}:null;
 };
 const bid=evalSide(bids,true),ask=evalSide(asks,false);
 if(!bid||!ask||bid.best>=ask.best)return null;
 const total=bid.notional+ask.notional;
 if(!Number.isFinite(total)||total<MIN_BOOK_USD||total>1e15)return null;
 const ratio=bid.notional/total;
 const side=ratio>=.70?"B":ratio<=.30?"A":null;
 return {
  symbol,side,ratio,notional:total,time:raw.time,
  bestBid:bid.best,bestAsk:ask.best,
 };
}
export class SentinelEngine {
 constructor({now=()=>Date.now()}={}){
  this.now=now;this.seen=new Map();this.books=new Map();this.cooldown=new Map();this.printCooldown=new Map();
 }
 resetVenue(symbol){
  this.books.delete(symbol);
  // Trade identities remain remembered through reconnects.
 }
 onTrades(data,symbol,{snapshot=false}={}){
  if(snapshot||!Array.isArray(data)||data.length>300)return [];
  const now=this.now(),result=[];
  for(const raw of data){
   const event=parseSentinelTrade(raw,symbol,now);
   if(!event||this.seen.has(event.event_id))continue;
   this.seen.set(event.event_id,now);
   const gate=symbol+":"+event.side;
   if(now-(this.printCooldown.get(gate)??-Infinity)<PRINT_COOLDOWN_MS)continue;
   this.printCooldown.set(gate,now);
   result.push(event);
  }
  for(const [key,at] of this.seen)if(now-at>PRINT_WINDOW_MS)this.seen.delete(key);
  if(this.seen.size>3000)this.seen.clear();
  return result;
 }
 onBook(data,symbol){
  const now=this.now(),book=parseSentinelBook(data,symbol,now);
  if(!book||!book.side){this.books.delete(symbol);return [];}
  const prev=this.books.get(symbol);
  if(prev&&book.time<=prev.time)return [];
  const count=prev&&prev.side===book.side&&book.time-prev.time<=5_000?
    prev.count+1:1;
  this.books.set(symbol,{side:book.side,time:book.time,count});
  if(count<3)return [];
  const key=symbol+":"+book.side;
  if(now-(this.cooldown.get(key)??-Infinity)<BOOK_COOLDOWN_MS)return [];
  this.cooldown.set(key,now);
  const slot=Math.floor(now/BOOK_COOLDOWN_MS);
  return [{
   event_id:hash("VETO_SENTINEL:V57:BOOK:"+symbol+":"+book.side+":"+slot),
   venue:"Hyperliquid",symbol,kind:"SUSTAINED_BOOK_IMBALANCE",side:book.side,
   price:book.side==="B"?book.bestBid:book.bestAsk,
   quote_notional:Math.round(book.notional*100)/100,
   source_time:new Date(book.time).toISOString(),
   observed_at:new Date(now).toISOString(),
   message_code:book.side==="B"?"RESTING_BID_HEAVY":"RESTING_ASK_HEAVY",
  }];
 }
}
/* Test source provenance: snapshots, recovered history and invalid future
   timestamps are not new events. Books are cancelable intent, not fills. */
