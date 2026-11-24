import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {buildEyeHistoricalAnalogs,type EyeHistoricalAnalogReport} from "@/domain/eye-historical-analogs";

/** On-demand, read-only market-pattern research using closed Hyperliquid bars. */
const API="https://api.hyperliquid.xyz/info";
const HOUR=3600000;
const MAX_AGE=39*24*HOUR; // request <= 39 days; accepted validation horizon <= 43d
const DEADLINE=8000;
const MAX_BODY=1050000;
const cache=new Map<string,{expires:number;data:EyeHistoricalAnalogReport}>();
const inFlight=new Map<string,Promise<EyeHistoricalAnalogReport>>();
const unavailable=(symbol:string)=>buildEyeHistoricalAnalogs([],symbol,Date.now());
async function load(symbol:string):Promise<EyeHistoricalAnalogReport>{
  try {
    const report=await getEyeLiteMarketReport();
    if(report.status==="UNAVAILABLE"||report.upstreamStatus!=="CURRENT"||
      report.observedAt<=0||Date.now()-report.observedAt>180000||
      !report.markets.some(item=>item.symbol===symbol))
      return unavailable(symbol);
    const now=Date.now();
    const response=await fetch(API,{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(DEADLINE),
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({type:"candleSnapshot",req:{
        coin:symbol,interval:"1h",startTime:now-MAX_AGE,endTime:now
      }})
    });
    if(!response.ok)return unavailable(symbol);
    const text=await response.text();
    if(text.length>MAX_BODY)return unavailable(symbol);
    const candles:unknown=JSON.parse(text);
    return buildEyeHistoricalAnalogs(candles,symbol,Date.now());
  } catch {return unavailable(symbol);}
}
export async function readEyeHistoricalAnalogs(symbol:string):Promise<EyeHistoricalAnalogReport>{
  if(!eyeMarketNameSafe(symbol))return unavailable(symbol);
  const cachedItem=cache.get(symbol);
  if(cachedItem&&cachedItem.expires>Date.now())return cachedItem.data;
  const inflight=inFlight.get(symbol);
  if(inflight)return inflight;
  const work=load(symbol).then(data=>{
    cache.set(symbol,{
      data,expires:Date.now()+(data.status==="OBSERVED"?4*60000:45000)
    });
    while(cache.size>24){
      const oldest=cache.keys().next().value;
      if(oldest===undefined)break;
      cache.delete(oldest);
    }
    return data;
  }).finally(()=>inFlight.delete(symbol));
  inFlight.set(symbol,work);
  return work;
}
