import { createServerFn } from "@tanstack/react-start";
import { isExpectedHyperliquidCandle } from "@/domain/veto-chart-source-identity";
import {
  AUTO_CHART_INTERVALS, AUTO_CHART_MS, AUTO_CHART_SYMBOLS,
  analyzeAutoChart, verifyAutoChartBars, type ChartInterval, type TechnicalReadout,
  type VerifiedChartBar,
} from "@/domain/veto-auto-chart-analysis";

/** Public, bounded server-side exchange reader. No Telegram login, exchange
 * credentials, trading permissions or client-supplied signal states.
 */
export type AutoChartResponse={
  symbol:string; interval:ChartInterval; source:"HYPERLIQUID_PUBLIC_CLOSED";
  observedAt:number; computedAt:number; expiresAt:number;
  bars:VerifiedChartBar[]; analysis:TechnicalReadout;
};
const symbols=new Set<string>(AUTO_CHART_SYMBOLS);
const intervals=new Set<string>(AUTO_CHART_INTERVALS);
const cache=new Map<string,{until:number;value:AutoChartResponse|null}>();
const pending=new Map<string,Promise<AutoChartResponse|null>>();
const finite=(x:number)=>Number.isFinite(x);
const ENDPOINT="https://api.hyperliquid.xyz/info";
async function retrieve(symbol:string,interval:ChartInterval):Promise<AutoChartResponse|null>{
  const duration=AUTO_CHART_MS[interval],end=Date.now(),start=end-155*duration;
  const response=await fetch(ENDPOINT,{
    method:"POST",
    headers:{"Content-Type":"application/json","Accept":"application/json"},
    cache:"no-store",signal:AbortSignal.timeout(6500),
    body:JSON.stringify({type:"candleSnapshot",req:{coin:symbol,interval,startTime:start,endTime:end}}),
  });
  if(!response.ok)return null;
  const head=Number(response.headers.get("content-length")||0);
  if(head>150000)return null;
  const text=await response.text();
  if(text.length>150000)return null;
  const raw:unknown=JSON.parse(text);
  if(!Array.isArray(raw)||raw.length>200||raw.length<55)return null;
  const bars:VerifiedChartBar[]=[];
  for(const record of raw){
    if(!record||typeof record!=="object"||Array.isArray(record))return null;
    const r=record as Record<string,unknown>;
    // Never display candles for the wrong instrument or timeframe even if the
    // exchange responds 200 OK. Both identifiers are mandatory evidence.
    if(!isExpectedHyperliquidCandle(r,symbol,interval))return null;
    // Reject absent fields rather than allowing Number(null) to synthesize a $0 candle.
    if(["t","T","o","h","l","c","v"].some(k=>r[k]===null||r[k]===undefined||r[k]===""))return null;
    const bar={
      at:Number(r["t"]),closedAt:Number(r["T"]),open:Number(r["o"]),high:Number(r["h"]),
      low:Number(r["l"]),close:Number(r["c"]),volume:Number(r["v"]),
    };
    if(![bar.at,bar.closedAt,bar.open,bar.high,bar.low,bar.close,bar.volume].every(finite))return null;
    bars.push(bar);
  }
  const now=Date.now();
  // Exchange responses sometimes include today's still-open tail. Drop only
  // those unfinished bars; NEVER silently discard malformed completed bars.
  const completed=bars.filter(b=>b.closedAt<=now);
  const verified=verifyAutoChartBars(completed,interval,now);
  const analysis=analyzeAutoChart(verified);
  if(!analysis)return null;
  return {symbol,interval,source:"HYPERLIQUID_PUBLIC_CLOSED",
    observedAt:analysis.at,computedAt:now,expiresAt:now+35000,bars:verified,analysis};
}
async function getCached(symbol:string,interval:ChartInterval):Promise<AutoChartResponse|null>{
  const key=symbol+"/"+interval,now=Date.now(),hit=cache.get(key);
  if(hit&&hit.until>now&&(!hit.value||hit.value.expiresAt>now))return hit.value;
  const waiting=pending.get(key);
  if(waiting)return waiting;
  const job=retrieve(symbol,interval).catch(()=>null);
  pending.set(key,job);
  try{
    const value=await job;
    if(cache.size>100)cache.clear();
    cache.set(key,{until:Date.now()+(value?30000:6000),value});
    return value;
  }finally{pending.delete(key);}
}
/** Short-lived observed research; absence stays absent, never mock values. */
export const getVetoAutoChart=createServerFn({method:"GET"})
  .validator((raw:{symbol:string;interval:ChartInterval})=>({
    symbol:typeof raw?.symbol==="string"&&symbols.has(raw.symbol)?raw.symbol:"",
    interval:typeof raw?.interval==="string"&&intervals.has(raw.interval)?raw.interval:"" as ChartInterval,
  }))
  .handler(async({data}):Promise<AutoChartResponse|null>=>{
    if(!data.symbol||!data.interval)return null;
    return getCached(data.symbol,data.interval);
  });
