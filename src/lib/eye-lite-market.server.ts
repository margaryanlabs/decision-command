import {EYE_MARKETS,eyeMarketNameSafe,realizedHourlyVol24h,selectEyeMarketUniverse,
 type EyeMarketReport,type EyeMarketSnapshot} from "@/domain/eye-lite-market";

const URL="https://api.hyperliquid.xyz/info";
const TIMEOUT=6500;
const CACHE_MS=90000;
const DISCLOSURE="mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive" as const;
let cached:{until:number;value:EyeMarketReport}|null=null;
let loading:Promise<EyeMarketReport>|null=null;
const volatilityCache=new Map<string,{until:number;value:number|null}>();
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
 source:"Hyperliquid",observedAt:Date.now(),status:"UNAVAILABLE",markets:[],disclosure:DISCLOSURE
});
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
   volatilityCache.set(symbol,{value:result,until:Date.now()+(result===null?30000:CACHE_MS)});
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
 try{raw=await info({type:"metaAndAssetCtxs"});}catch{return unavailable();}
 if(!Array.isArray(raw)||raw.length<2)return unavailable();
 const universe=obj(raw[0])["universe"];
 const markets=selectEyeMarketUniverse(universe,raw[1],now);
 if(!markets.length)return unavailable();
 // Three high-traffic features are prefetched; other markets get an on-demand
 // volatility calculation only when opened, instead of 60 candle requests per refresh.
 const prefetch=markets.filter(m=>(EYE_MARKETS as readonly string[]).slice(0,3).includes(m.symbol));
 const samples=await Promise.all(prefetch.map(async m=>({symbol:m.symbol,vol:await loadVolatility(m.symbol)})));
 const lookup=new Map(samples.map(v=>[v.symbol,v.vol]));
 const complete:EyeMarketSnapshot[]=markets.map(m=>{
   const vol=lookup.get(m.symbol)??null;
   return {...m,realizedVol24hPct:vol,volObservedAt:vol!==null?now:null};
 });
 return {source:"Hyperliquid",observedAt:now,status:complete.length>=8?"READY":"PARTIAL",
   markets:complete,disclosure:DISCLOSURE};
}
async function getBase():Promise<EyeMarketReport>{
 if(cached&&cached.until>Date.now())return cached.value;
 if(!loading)loading=baseMarketReport().catch(()=>unavailable()).then(report=>{
   cached={value:report,until:Date.now()+(report.markets.length?CACHE_MS:30000)};
   return report;
 }).finally(()=>{loading=null;});
 return loading;
}
/** Selected market volatility is fetched on demand; does not mutate shared cached reports. */
export async function getEyeLiteMarketReport(selected?:string):Promise<EyeMarketReport>{
 const base=await getBase();
 if(!selected||!eyeMarketNameSafe(selected)||!base.markets.some(x=>x.symbol===selected))return base;
 const target=base.markets.find(x=>x.symbol===selected)!;
 if(target.realizedVol24hPct!==null)return base;
 const vol=await loadVolatility(selected);
 if(vol===null)return base;
 return {...base,markets:base.markets.map(m=>m.symbol!==selected?m:{
   ...m,realizedVol24hPct:vol,volObservedAt:Date.now()
 })};
}
