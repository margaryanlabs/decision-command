import {EYE_MARKETS,eyeMarketNameSafe,realizedHourlyVol24h,selectEyeMarketUniverse,
 type EyeMarketReport,type EyeMarketSnapshot} from "@/domain/eye-lite-market";

const URL="https://api.hyperliquid.xyz/info";
const TIMEOUT=6500;
const CACHE_MS=90000;
const LAST_GOOD_MS=180000;
const DISCLOSURE="mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive" as const;
let cached:{until:number;value:EyeMarketReport}|null=null;
let lastGood:{until:number;value:EyeMarketReport}|null=null;
let loading:Promise<EyeMarketReport>|null=null;
const volatilityCache=new Map<string,{until:number;value:number|null;observedAt:number}>();
const pendingVolatility=new Map<string,Promise<number|null>>();
async function info(body:unknown):Promise<unknown>{
 const response=await fetch(URL,{
   method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
   body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(TIMEOUT)
 });
 if(!response.ok)throw Error("HYPERLIQUID_HTTP_"+response.status);
 const raw=await response.text();
 if(raw.length>2_500_000)throw Error("HYPERLIQUID_PAYLOAD_LARGE");
 return JSON.parse(raw);
}
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const value=(v:unknown)=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
const unavailable=():EyeMarketReport=>({
 // No upstream observation was received. A failure timestamp is NOT a market tick.
 source:"Hyperliquid",observedAt:0,status:"UNAVAILABLE",markets:[],disclosure:DISCLOSURE
});
const fallback=():EyeMarketReport=>{
 const previous=lastGood;
 if(previous&&previous.until>Date.now())
   // The original observedAt is deliberately preserved. Do not relabel cached
   // quotes as a fresh exchange observation or mix them with new volatility.
   return {...previous.value,status:"PARTIAL",upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"};
 return unavailable();
};
async function loadVolatility(symbol:string):Promise<number|null>{
 if(!eyeMarketNameSafe(symbol))return null;
 const hit=volatilityCache.get(symbol);
 if(hit&&hit.until>Date.now())return hit.value;
 const flight=pendingVolatility.get(symbol);
 if(flight)return flight;
 const job=(async()=>{
   try{
     const now=Date.now();
     const response=await info({type:"candleSnapshot",req:{coin:symbol,interval:"1h",
       startTime:now-30*3600000,endTime:now}});
     if(!Array.isArray(response))return null;
     const bars=response.map(raw=>{const r=obj(raw);return {t:value(r["t"]),T:value(r["T"]),c:value(r["c"])};});
     return realizedHourlyVol24h(bars,now);
   }catch{return null;}
 })().then(result=>{
   const receivedAt=Date.now();
   volatilityCache.set(symbol,{value:result,until:receivedAt+(result===null?30000:CACHE_MS),
     observedAt:receivedAt});
   // Cap memory irrespective of how many users search different markets.
   while(volatilityCache.size>80){const first=volatilityCache.keys().next().value;if(!first)break;volatilityCache.delete(first);}
   return result;
 }).finally(()=>pendingVolatility.delete(symbol));
 pendingVolatility.set(symbol,job);
 return job;
}
async function baseMarketReport():Promise<EyeMarketReport>{
 const now=Date.now();
 let raw:unknown;
 try{raw=await info({type:"metaAndAssetCtxs"});}catch{return fallback();}
 if(!Array.isArray(raw)||raw.length<2)return fallback();
 const universe=obj(raw[0])["universe"];
 const markets=selectEyeMarketUniverse(universe,raw[1],now);
 if(!markets.length)return fallback();
 // Show the provider's current market tape as soon as metaAndAssetCtxs has
 // been validated. Realized volatility is optional, slower enrichment and
 // cannot hold the whole 60-market response hostage.
 const report:EyeMarketReport={source:"Hyperliquid",observedAt:now,
   status:markets.length>=8?"READY":"PARTIAL",upstreamStatus:"CURRENT",
   markets,disclosure:DISCLOSURE};
 lastGood={value:report,until:Date.now()+LAST_GOOD_MS};
 return report;
}
async function getBase():Promise<EyeMarketReport>{
 if(cached&&cached.until>Date.now())return cached.value;
 if(!loading)loading=baseMarketReport().catch(()=>fallback()).then(report=>{
   const now=Date.now();
   const until=report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE"
     ? Math.min(now+30_000,lastGood?.until??now)
     : now+(report.markets.length?CACHE_MS:30_000);
   cached={value:report,until};
   // Start a small bounded asynchronous volatility warm-up. Each request
   // shares its pending promise and has its own upstream timeout.
   if(report.markets.length&&report.upstreamStatus==="CURRENT") {
     for(const m of report.markets.filter(m=>
       (EYE_MARKETS as readonly string[]).slice(0,3).includes(m.symbol))) {
       void loadVolatility(m.symbol);
     }
   }
   return report;
 }).finally(()=>{loading=null;});
 return loading;
}
/** Return validated source markets immediately; enrich volatility only when
 * a separate closed-candle source has settled. Never manufacture a value or
 * change the base tape's exchange observation timestamp. */
export async function getEyeLiteMarketReport(selected?:string):Promise<EyeMarketReport>{
 const base=await getBase();
 if(!base.markets.length||base.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE")
   return base;
 if(selected&&eyeMarketNameSafe(selected)&&base.markets.some(x=>x.symbol===selected)){
   // On-demand fetch is non-blocking; the UI performs one bounded follow-up.
   void loadVolatility(selected);
 }
 const now=Date.now();
 return {...base,markets:base.markets.map(m=>{
   const hit=volatilityCache.get(m.symbol);
   const vol=hit&&hit.until>now?hit.value:null;
   return {...m,realizedVol24hPct:vol,
     volObservedAt:vol!==null&&hit?hit.observedAt:null};
 })};
}
