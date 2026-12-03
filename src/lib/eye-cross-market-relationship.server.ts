import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";
import {
  buildEyeCrossMarketRelationship,emptyEyeCrossMarketRelationship,
  type EyeCrossMarketRelationship
} from "@/domain/eye-cross-market-relationship";

import {eyeVenueCandleIdentity} from "@/domain/eye-venue-candle-identity.mjs";

const API="https://api.hyperliquid.xyz/info";
const HOURS=3600000;
const TIMEOUT=6500;
const CACHE=90000;
const cached=new Map<string,{expires:number;value:EyeCrossMarketRelationship}>();
const running=new Map<string,Promise<EyeCrossMarketRelationship>>();
const missing=(base:string,peer:string)=>emptyEyeCrossMarketRelationship(base,peer);

/** Strict quote and instrument admission; no user-supplied venue, asset alias or key. */
async function load(base:string,peer:string):Promise<EyeCrossMarketRelationship>{
  try{
    const report=await getEyeLiteMarketReport();
    const timestamp=Date.now();
    if(report.status==="UNAVAILABLE"||report.upstreamStatus!=="CURRENT"||
      report.observedAt<=0||timestamp-report.observedAt>180000||
      !report.markets.some(m=>m.symbol===base)||
      !report.markets.some(m=>m.symbol===peer))return missing(base,peer);
    const cutoff=Date.now();
    const query=async(symbol:string):Promise<unknown>=>{
      const response=await fetch(API,{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(TIMEOUT),
        headers:{"content-type":"application/json","accept":"application/json"},
        body:JSON.stringify({type:"candleSnapshot",req:{
          coin:symbol,interval:"1h",startTime:cutoff-179*HOURS,endTime:cutoff
        }})
      });
      if(!response.ok)throw Error("RELATION_UPSTREAM_HTTP_"+response.status);
      const body=await response.text();
      if(body.length>420000)throw Error("RELATION_UPSTREAM_TOO_LARGE");
      const raw:unknown=JSON.parse(body);
      if(!eyeVenueCandleIdentity(raw,symbol,"1h"))throw Error("RELATION_SOURCE_IDENTITY_MISMATCH");
      return raw;
    };
    const [left,right]=await Promise.all([query(base),query(peer)]);
    return buildEyeCrossMarketRelationship(left,right,base,peer,cutoff);
  }catch{return missing(base,peer);}
}
export async function readEyeCrossMarketRelationship(
  base:string,peer:string
):Promise<EyeCrossMarketRelationship>{
  if(!eyeMarketNameSafe(base)||!eyeMarketNameSafe(peer)||base===peer)
    return missing(base,peer);
  const key=base+"|"+peer;
  const now=Date.now();
  const hit=cached.get(key);
  if(hit&&hit.expires>now)return hit.value;
  const inFlight=running.get(key);
  if(inFlight)return inFlight;
  const job=load(base,peer).then(value=>{
    cached.set(key,{value,expires:Date.now()+(value.status==="UNAVAILABLE"?20000:CACHE)});
    while(cached.size>40){
      const earliest=cached.keys().next().value;
      if(!earliest)break;
      cached.delete(earliest);
    }
    return value;
  }).finally(()=>running.delete(key));
  running.set(key,job);
  return job;
}
