import {EYE_MARKETS,realizedHourlyVol24h,type EyeMarketReport,type EyeMarketSnapshot,type EyeMarketSymbol} from "@/domain/eye-lite-market";

const URL="https://api.hyperliquid.xyz/info";
const TIMEOUT=6000;
const CACHE_MS=90000;
let cached:{until:number;value:EyeMarketReport}|null=null;
let loading:Promise<EyeMarketReport>|null=null;
async function info(data:unknown):Promise<unknown>{
 const response=await fetch(URL,{
   method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
   body:JSON.stringify(data),cache:"no-store",signal:AbortSignal.timeout(TIMEOUT)
 });
 if(!response.ok)throw Error("HYPERLIQUID_HTTP_"+response.status);
 const text=await response.text();
 if(text.length>2_500_000)throw Error("HYPERLIQUID_PAYLOAD_LARGE");
 return JSON.parse(text);
}
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const number=(value:unknown)=>typeof value==="string"||typeof value==="number"?Number(value):NaN;
async function marketReport():Promise<EyeMarketReport>{
 const now=Date.now();
 let payload:unknown;
 try{payload=await info({type:"metaAndAssetCtxs"});}catch{
   return {source:"Hyperliquid",observedAt:now,status:"UNAVAILABLE",markets:[],
     disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
 }
 if(!Array.isArray(payload)||payload.length<2||!Array.isArray(payload[1])){
   return {source:"Hyperliquid",observedAt:now,status:"UNAVAILABLE",markets:[],
    disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
 }
 const universe=obj(payload[0])["universe"];
 if(!Array.isArray(universe))throw Error("HYPERLIQUID_META_INVALID");
 const contexts=payload[1] as unknown[];
 const marketIndexes=new Map(universe.map((item,i)=>[obj(item)["name"],i]));
 const markets:EyeMarketSnapshot[]=await Promise.all(EYE_MARKETS.map(async(symbol:EyeMarketSymbol)=>{
   const index=marketIndexes.get(symbol);const context=index===undefined?{}:obj(contexts[index]);
   const px=number(context["markPx"]),previous=number(context["prevDayPx"]);
   const vol=number(context["dayNtlVlm"]),funding=number(context["funding"]),oi=number(context["openInterest"]);
   if(!Number.isFinite(px)||px<=0||!Number.isFinite(previous)||previous<=0||
     !Number.isFinite(vol)||vol<0||!Number.isFinite(funding)||!Number.isFinite(oi)||oi<0)return null;
   let rv:number|null=null,rvAt:number|null=null;
   try{
     const response=await info({type:"candleSnapshot",req:{coin:symbol,interval:"1h",
       startTime:now-30*3_600_000,endTime:now}});
     if(Array.isArray(response)){
       const bars=response.map(c=>{const r=obj(c);return {t:number(r["t"]),T:number(r["T"]),c:number(r["c"])};});
       rv=realizedHourlyVol24h(bars,now);
       if(rv!==null)rvAt=now;
     }
   }catch{/* Return real quotes without pretending volatility was measured. */}
   return {symbol,markPx:px,change24hPct:(px-previous)/previous*100,
     volume24hUsd:vol,openInterestUsd:oi*px,fundingRate:funding,
     realizedVol24hPct:rv,priceObservedAt:now,volObservedAt:rvAt};
 })).then(items=>items.filter((x):x is EyeMarketSnapshot=>x!==null));
 const status=markets.length===0?"UNAVAILABLE":markets.length===EYE_MARKETS.length&&markets.every(x=>x.realizedVol24hPct!==null)?"READY":"PARTIAL";
 return {source:"Hyperliquid",observedAt:now,status,markets,
   disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive"};
}
export async function getEyeLiteMarketReport():Promise<EyeMarketReport>{
 if(cached&&cached.until>Date.now())return cached.value;
 if(!loading)loading=marketReport().catch(()=>({
   source:"Hyperliquid" as const,observedAt:Date.now(),status:"UNAVAILABLE" as const,markets:[],
   disclosure:"mark/24h prevDayPx and 24h realized volatility from closed 1h candles; not predictive" as const
 })).then(value=>{cached={value,until:Date.now()+(value.status==="UNAVAILABLE"?30000:CACHE_MS)};return value;})
 .finally(()=>{loading=null;});
 return loading;
}
