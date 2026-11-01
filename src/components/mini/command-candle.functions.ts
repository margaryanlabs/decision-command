import { createServerFn } from "@tanstack/react-start";
import { observedClosedCandles } from "@/domain/observed-closed-candles";
import { buildCommandCandleResearch, type CommandResearchPlan } from "@/domain/command-candle-research";
import type { Candle } from "@/data/market/market-intelligence";

/** Server-only public market research: bounded request, allowlisted venue and
 * instrument, no private credentials, no acceptance of trading approvals from
 * the browser, no exchange order transport.
 */
const ENDPOINT = "https://api.hyperliquid.xyz/info";
const SYMBOLS = new Set(["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"]);
const TTL_MS = 45_000;
const cache = new Map<string,{ until:number; plan:CommandResearchPlan|null }>();
const inflight = new Map<string,Promise<CommandResearchPlan|null>>();
type RawCandle = {t:unknown;T:unknown;o:unknown;h:unknown;l:unknown;c:unknown;v:unknown;n:unknown};
const finite = (n:number) => Number.isFinite(n);
async function fetchVerifiedResearch(symbol:string):Promise<CommandResearchPlan|null> {
  const now=Date.now();
  const startTime=now-98*15*60_000;
  const response=await fetch(ENDPOINT,{
    method:"POST", headers:{"Content-Type":"application/json","Accept":"application/json"},
    cache:"no-store",signal:AbortSignal.timeout(6_500),
    body:JSON.stringify({type:"candleSnapshot",req:{coin:symbol,interval:"15m",startTime,endTime:now}}),
  });
  if (!response.ok) return null;
  const size=response.headers.get("content-length");
  if(size && Number(size)>120_000)return null;
  const body=await response.text();
  if(body.length>120_000)return null;
  const raw:unknown=JSON.parse(body);
  if(!Array.isArray(raw)||raw.length<48||raw.length>105)return null;
  const normalized:Candle[]=[];
  for(const value of raw as RawCandle[]) {
    if(!value || typeof value!=="object" || Array.isArray(value))return null;
    const candle:Candle={
      openTime:Number(value.t), closeTime:Number(value.T),
      open:Number(value.o),high:Number(value.h),low:Number(value.l),
      close:Number(value.c),volume:Number(value.v),trades:Number(value.n),
    };
    if(![candle.openTime,candle.closeTime,candle.open,candle.high,candle.low,candle.close,candle.volume,candle.trades].every(finite))
      return null;
    normalized.push(candle);
  }
  const observed=observedClosedCandles(normalized,Date.now());
  return buildCommandCandleResearch(symbol,observed,Date.now());
}
async function cachedResearch(symbol:string):Promise<CommandResearchPlan|null> {
  const now=Date.now();
  const cached=cache.get(symbol);
  if(cached && cached.until>now && (!cached.plan || cached.plan.expiresAt>now)) return cached.plan;
  const pending=inflight.get(symbol);
  if(pending)return pending;
  const job=fetchVerifiedResearch(symbol).catch(()=>null);
  inflight.set(symbol,job);
  try {
    const plan=await job;
    cache.set(symbol,{until:Date.now()+TTL_MS,plan});
    return plan;
  } finally {inflight.delete(symbol);}
}
export const getCommandCandleResearch=createServerFn({method:"GET"})
  .validator((raw:{symbol:string})=>({
    symbol:typeof raw?.symbol==="string" && SYMBOLS.has(raw.symbol) ? raw.symbol : "",
  }))
  .handler(async({data}):Promise<CommandResearchPlan|null>=>{
    if(!data.symbol)return null;
    return cachedResearch(data.symbol);
  });
