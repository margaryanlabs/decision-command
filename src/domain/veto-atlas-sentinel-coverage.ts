import {parseVerifiedEyeMarketReport,type EyeMarketLoadState} from "./eye-lite-market.ts";
const maxAgeMs=180000;
function median(values:number[]):number|null{
 if(!values.length)return null;
 const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
 return sorted.length%2?sorted[i]!:sorted[i-1]!/2+sorted[i]!/2;
}
/** Observational coverage only, not a Sentinel feature admission or leverage estimate. */
export function atlasSentinelCoverage(raw:unknown,state:EyeMarketLoadState,now:number){
 const boundary={source:"Hyperliquid" as const,scope:"DISPLAYED_VENUE_SAMPLE" as const,admission:"NOT_ADMITTED" as const,score:null,probability:null,tradeAuthorized:false as const};
 const unavailable=(reason:string)=>({...boundary,status:"UNAVAILABLE" as const,reason,observedAt:null,coverage:null});
 if(state!=="ready"||!Number.isSafeInteger(now)||now<=0)return unavailable("SOURCE_NOT_READY");
 const r=parseVerifiedEyeMarketReport(raw,now);
 if(!r||r.upstreamStatus!=="CURRENT"||r.status==="UNAVAILABLE"||r.observedAt>now||now-r.observedAt>maxAgeMs)return unavailable("CURRENT_SOURCE_REQUIRED");
 const ratios:number[]=[],vols:number[]=[];let zeroVolume=0,invalidRatio=0,staleVol=0,missingVol=0,positive=0,negative=0,flat=0;
 for(const m of r.markets){
  if(m.volume24hUsd===0)zeroVolume++;
  else {const ratio=m.openInterestUsd/m.volume24hUsd;if(Number.isFinite(ratio))ratios.push(ratio);else invalidRatio++;}
  if(m.fundingRate>0)positive++;else if(m.fundingRate<0)negative++;else flat++;
  if(m.realizedVol24hPct===null||m.volObservedAt===null)missingVol++;
  else if(m.volObservedAt>now||now-m.volObservedAt>maxAgeMs)staleVol++;
  else vols.push(m.realizedVol24hPct);
 }
 const count=r.markets.length;
 return {...boundary,status:"OBSERVED" as const,reason:"DESCRIPTIVE_ONLY",observedAt:r.observedAt,coverage:{count,
  turnover:{count:ratios.length,zeroVolume,invalidRatio,medianOiToVolume24h:median(ratios)},
  funding:{positive,negative,flat,intervalVerified:false as const},
  volatility:{count:vols.length,missing:missingVol,stale:staleVol,median24hPct:median(vols),alignedWindowsVerified:false as const}}};
}
