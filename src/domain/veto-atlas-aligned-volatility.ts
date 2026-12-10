import {parseVerifiedEyeMarketReport,type EyeMarketLoadState} from "./eye-lite-market.ts";
const H=3600000,MAX_AGE=180000;
/** Same-window descriptive comparison. Receipt metadata is shape-checked, not independently attested. */
export function atlasAlignedVolatility(raw:unknown,state:EyeMarketLoadState,now:number){
 const boundary={source:"Hyperliquid" as const,scope:"DISPLAYED_VENUE_SAMPLE" as const,admission:"NOT_ADMITTED" as const,rightsStatus:"UNREVIEWED" as const,hashesVerified:false as const,providerAttested:false as const,score:null,probability:null,tradeAuthorized:false as const};
 const unavailable=(reason:string)=>({...boundary,status:"UNAVAILABLE" as const,reason,observedAt:null,comparison:null});
 if(state!=="ready"||!Number.isSafeInteger(now)||now<25*H)return unavailable("SOURCE_NOT_READY");
 const report=parseVerifiedEyeMarketReport(raw,now);
 if(!report||report.upstreamStatus!=="CURRENT"||report.status==="UNAVAILABLE"||report.observedAt>now||now-report.observedAt>MAX_AGE)return unavailable("CURRENT_SOURCE_REQUIRED");
 const lastCloseAt=Math.floor(now/H)*H-1,firstCloseAt=lastCloseAt-24*H;
 const counts={missing:0,stale:0,legacy:0,otherWindow:0,aligned:0};
 const items:{symbol:string;value:number;receiptSha256:string}[]=[];
 for(const m of report.markets){
  if(m.realizedVol24hPct===null||m.volObservedAt===null){counts.missing++;continue;}
  if(m.volObservedAt>now||now-m.volObservedAt>MAX_AGE){counts.stale++;continue;}
  const r=m.volatilityReceipt;
  if(!r){counts.legacy++;continue;}
  if(r.firstCloseAt!==firstCloseAt||r.lastCloseAt!==lastCloseAt){counts.otherWindow++;continue;}
  counts.aligned++;items.push({symbol:m.symbol,value:r.value,receiptSha256:r.receiptSha256});
 }
 items.sort((a,b)=>a.symbol<b.symbol?-1:a.symbol>b.symbol?1:0);
 const values=items.map(v=>v.value).sort((a,b)=>a-b),n=values.length,i=Math.floor(n/2);
 const stats=n>=2?{median24hPct:n%2?values[i]!:values[i-1]!/2+values[i]!/2,min24hPct:values[0]!,max24hPct:values[n-1]!}:null;
 return {...boundary,status:stats?"COMPARABLE_SAMPLE" as const:"INSUFFICIENT_ALIGNED_SAMPLE" as const,reason:stats?"DESCRIPTIVE_ONLY":"TWO_ALIGNED_RECEIPTS_REQUIRED",observedAt:report.observedAt,comparison:{count:report.markets.length,counts,firstCloseAt,lastCloseAt,items,stats}};
}
