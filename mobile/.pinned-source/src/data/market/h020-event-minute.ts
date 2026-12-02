/**
 * H020 public read-only targeted 1m window for a previously published VETO event.
 * One 60-candle request per user-selected, pre-filtered event; no private APIs.
 *
 * Binance USDⓈ-M: GET /fapi/v1/klines?interval=1m&startTime&endTime&limit=60.
 * Hyperliquid: POST /info candleSnapshot {coin,interval,startTime,endTime}.
 * Both are public trade candles, NOT executable quotes or funding evidence.
 */
import {H020_MINUTE,type H020Bar,type H020Event,type H020Venue,type H020Window} from "../../domain/research-h020-event-minute.ts";

const BINANCE="https://fapi.binance.com/fapi/v1/klines";
const HYPERLIQUID="https://api.hyperliquid.xyz/info";
export type H020MinuteSourceErrorCode="SOURCE_REJECTED"|"SOURCE_UNAVAILABLE"|"CANDLE_GAP"|"MALFORMED_CANDLE";
export class H020MinuteSourceError extends Error{
 readonly code:H020MinuteSourceErrorCode;
 constructor(code:H020MinuteSourceErrorCode){
  super(code);this.name="H020MinuteSourceError";this.code=code;
 }
}
const toNumber=(x:unknown)=>{
  if((typeof x!=="string"&&typeof x!=="number")||
     (typeof x==="string"&&!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(x)))return Number.NaN;
  return Number(x);
};
export function parseH020PublicBars(raw:unknown,venue:H020Venue,event:H020Event):H020Bar[]{
 if(!Array.isArray(raw)||raw.length!==60)throw new H020MinuteSourceError("CANDLE_GAP");
 const candles=raw.map((r:unknown,i):H020Bar=>{
   let openTime=NaN,closeTime=NaN,open=NaN,close=NaN,high=NaN,low=NaN,volume=NaN,trades=NaN;
   if(venue==="Binance USDⓈ-M"){
     if(!Array.isArray(r)||r.length<9)throw new H020MinuteSourceError("MALFORMED_CANDLE");
     openTime=toNumber(r[0]);open=toNumber(r[1]);high=toNumber(r[2]);
     low=toNumber(r[3]);close=toNumber(r[4]);volume=toNumber(r[5]);
     closeTime=toNumber(r[6]);trades=toNumber(r[8]);
   }else{
     if(!r||typeof r!=="object"||Array.isArray(r))throw new H020MinuteSourceError("MALFORMED_CANDLE");
     const item=r as Record<string,unknown>;
     if(item["s"]!==event.symbol||item["i"]!=="1m")throw new H020MinuteSourceError("MALFORMED_CANDLE");
     openTime=toNumber(item["t"]);closeTime=toNumber(item["T"]);open=toNumber(item["o"]);
     high=toNumber(item["h"]);low=toNumber(item["l"]);close=toNumber(item["c"]);
     volume=toNumber(item["v"]);trades=toNumber(item["n"]);
   }
   if(openTime!==event.entryMinute+i*H020_MINUTE||
     closeTime!==openTime+H020_MINUTE-1)throw new H020MinuteSourceError("CANDLE_GAP");
   if(![openTime,closeTime,open,close,high,low,volume,trades].every(Number.isFinite)||
     open<=0||close<=0||high<Math.max(open,low,close)||low<=0||
     low>Math.min(open,close)||volume<0||trades<0)throw new H020MinuteSourceError("MALFORMED_CANDLE");
   return{openTime,closeTime,open,close,high,low,volume,trades};
 });
 return candles;
}
export function h020PublicRequest(event:H020Event,venue:H020Venue){
 const endTime=event.entryMinute+60*H020_MINUTE-1;
 if(venue==="Binance USDⓈ-M"){
   const params=new URLSearchParams({symbol:event.symbol+"USDT",interval:"1m",
     startTime:String(event.entryMinute),endTime:String(endTime),limit:"60"});
   return{url:BINANCE+"?"+params,method:"GET" as const,body:null};
 }
 if(venue!=="Hyperliquid")throw new H020MinuteSourceError("SOURCE_REJECTED");
 return{url:HYPERLIQUID,method:"POST" as const,body:JSON.stringify({
   type:"candleSnapshot",req:{coin:event.symbol,interval:"1m",startTime:event.entryMinute,endTime},
 })};
}
export async function fetchH020MinuteWindow(event:H020Event,venue:H020Venue,signal?:AbortSignal):Promise<H020Window>{
 const requestedAt=Date.now();
 if(!event||event.entryMinute+60*H020_MINUTE+5000>requestedAt||
   requestedAt-event.entryMinute>72*60*H020_MINUTE||
   !["BTC","ETH","SOL"].includes(event.symbol)||
   !["Binance USDⓈ-M","Hyperliquid"].includes(venue))
   throw new H020MinuteSourceError("SOURCE_REJECTED");
 const spec=h020PublicRequest(event,venue);
 const timer=new AbortController();const onAbort=()=>timer.abort();
 signal?.addEventListener("abort",onAbort,{once:true});
 const timeout=setTimeout(()=>timer.abort(),12_000);
 try{
  const response=await fetch(spec.url,{method:spec.method,body:spec.body,
    headers:spec.method==="POST"?{"Content-Type":"application/json",Accept:"application/json"}:{Accept:"application/json"},
    signal:timer.signal});
  if(!response.ok)throw new H020MinuteSourceError("SOURCE_UNAVAILABLE");
  const raw:unknown=await response.json();
  const bars=parseH020PublicBars(raw,venue,event);
  return{venue,symbol:event.symbol,slug:event.slug,fetchedAt:Date.now(),bars};
 }catch(e){
  if(e instanceof H020MinuteSourceError)throw e;
  throw new H020MinuteSourceError("SOURCE_UNAVAILABLE");
 }finally{
  clearTimeout(timeout);signal?.removeEventListener("abort",onAbort);
 }
}
