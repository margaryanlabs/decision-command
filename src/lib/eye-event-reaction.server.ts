import {readEyeLiteContext} from "@/lib/eye-lite-context.server";
import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {emptyEyeEventStudy,measureEyeEventStudy,type EyeEventStudy} from "@/domain/eye-event-reaction";
import {eyeVenueCandleIdentity} from "@/domain/eye-venue-candle-identity.mjs";
import type {EyeHeadlineTimeBasis} from "@/domain/eye-lite-context";

/** Strictly bounded research-only event observation: users cannot supply timestamps. */
const URL="https://api.hyperliquid.xyz/info";
const MINUTE=60000,MAX_AGE=48*3600000,TIMEOUT=6500;
const cache=new Map<string,{until:number;value:EyeEventStudy}>();
const pending=new Map<string,Promise<EyeEventStudy>>();
const https=(input:string)=>{
  try {const url=new globalThis.URL(input);return url.protocol==="https:"&&!url.username&&!url.password;}
  catch{return false;}
};
function missing(symbol:string,id:string,time:number,basis:EyeHeadlineTimeBasis):EyeEventStudy{
  return emptyEyeEventStudy(symbol,id,time,basis);
}
async function readFromVenue(
  symbol:string,eventId:string,eventAt:number,basis:EyeHeadlineTimeBasis
):Promise<EyeEventStudy>{
  try{
    const now=Date.now();
    const anchor=Math.floor(eventAt/MINUTE)*MINUTE-MINUTE;
    const response=await fetch(URL,{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(TIMEOUT),
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({type:"candleSnapshot",req:{
        coin:symbol,interval:"1m",startTime:anchor-61*MINUTE,
        endTime:Math.min(now,anchor+62*MINUTE)
      }})
    });
    if(!response.ok)return missing(symbol,eventId,eventAt,basis);
    const rawText=await response.text();
    if(rawText.length>190000)return missing(symbol,eventId,eventAt,basis);
    const raw:unknown=JSON.parse(rawText);
    if(!eyeVenueCandleIdentity(raw,symbol,"1m"))return missing(symbol,eventId,eventAt,basis);
    // Cutoff is the request time, not response completion. A forming snapshot
    // must not become a closed observation merely while the HTTP call is in flight.
    return measureEyeEventStudy(raw,symbol,eventId,eventAt,basis,now);
  }catch{return missing(symbol,eventId,eventAt,basis);}
}
export async function readEyeEventReaction(
  symbol:string,eventId:string
):Promise<EyeEventStudy|null>{
  if(!eyeMarketNameSafe(symbol)||!eventId||eventId.length>850)return null;
  const context=await readEyeLiteContext();
  if(context.sources.news!=="READY"||Date.now()-context.asOf>15*60000)return null;
  const event=context.news.find(item=>item.id===eventId);
  if(!event||!https(event.url))return null;
  const now=Date.now();
  if(!Number.isSafeInteger(event.publishedAt)||event.publishedAt>now||
     now-event.publishedAt>MAX_AGE)return null;
  const report=await getEyeLiteMarketReport();
  if(report.status==="UNAVAILABLE"||
    report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE"||
    now-report.observedAt>180000||
    !report.markets.some(row=>row.symbol===symbol))return null;
  const basis=event.timestampBasis??"UNSPECIFIED";
  const key=[symbol,event.id,event.publishedAt,basis].join("|");
  const previous=cache.get(key);
  if(previous&&previous.until>now)return previous.value;
  const running=pending.get(key);
  if(running)return running;
  const job=readFromVenue(symbol,event.id,event.publishedAt,basis).then(value=>{
    const ttl=value.status==="OBSERVED"?90000:value.status==="PARTIAL"?30000:15000;
    cache.set(key,{value,until:Date.now()+ttl});
    while(cache.size>45){
      const first=cache.keys().next().value;
      if(first===undefined)break;
      cache.delete(first);
    }
    return value;
  }).finally(()=>pending.delete(key));
  pending.set(key,job);
  return job;
}
