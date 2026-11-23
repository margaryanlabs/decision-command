import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {buildEyeAutopsySnapshot,type EyeAutopsySnapshot} from "@/domain/eye-market-autopsy";

/** Read-only closed-candle evidence. No user accounts, trading endpoints or AI inference. */
const API="https://api.hyperliquid.xyz/info";
const TIMEOUT=6500;
const HOUR=3600000;
const CACHE_MS=90000;
const cache=new Map<string,{until:number;value:EyeAutopsySnapshot}>();
const pending=new Map<string,Promise<EyeAutopsySnapshot>>();
const empty=(symbol:string)=>buildEyeAutopsySnapshot([],symbol,Date.now());
async function load(symbol:string):Promise<EyeAutopsySnapshot>{
  try{
    // Reject arbitrary client-supplied coin identifiers that are not in the
    // currently retrieved Hyperliquid perpetual universe.
    const report=await getEyeLiteMarketReport();
    if(!report.markets.some(row=>row.symbol===symbol)||
      report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE")return empty(symbol);
    const now=Date.now();
    const response=await fetch(API,{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(TIMEOUT),
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({type:"candleSnapshot",req:{
        coin:symbol,interval:"1h",startTime:now-30*HOUR,endTime:now
      }})
    });
    if(!response.ok)return empty(symbol);
    const body=await response.text();
    if(body.length>250_000)return empty(symbol);
    const raw:unknown=JSON.parse(body);
    return buildEyeAutopsySnapshot(raw,symbol,Date.now());
  }catch{return empty(symbol);}
}
/** Cache only source observations. Unavailable statuses have no live timestamp. */
export async function readEyeMarketAutopsy(symbol:string):Promise<EyeAutopsySnapshot>{
  if(!eyeMarketNameSafe(symbol))return empty(symbol);
  const hit=cache.get(symbol),now=Date.now();
  if(hit&&hit.until>now)return hit.value;
  const running=pending.get(symbol);
  if(running)return running;
  const job=load(symbol).then(result=>{
    cache.set(symbol,{value:result,until:Date.now()+
      (result.status==="UNAVAILABLE"?30000:CACHE_MS)});
    while(cache.size>40){
      const first=cache.keys().next().value;
      if(first===undefined)break;
      cache.delete(first);
    }
    return result;
  }).finally(()=>pending.delete(symbol));
  pending.set(symbol,job);
  return job;
}
