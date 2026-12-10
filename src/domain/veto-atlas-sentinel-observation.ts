import {parseVerifiedEyeMarketReport,type EyeMarketLoadState} from "./eye-lite-market.ts";

/** Only a same-venue snapshot. No independently verified receipts or calibrated risk. */
export function atlasSentinelObservation(raw:unknown,state:EyeMarketLoadState,now:number){
 const base={source:"Hyperliquid" as const,instrumentType:"PERPETUAL" as const,scope:"DISPLAYED_VENUE_SAMPLE" as const,score:null,probability:null,riskSeverity:null,calibratedRisk:false as const,tradeAuthorized:false as const,monitoring:"NOT_ATTESTED" as const};
 const unavailable=(reason:string)=>({...base,state:"UNAVAILABLE" as const,reason,observedAt:null,breadth:null});
 if(!Number.isSafeInteger(now)||now<=0||state!=="ready")return unavailable("SOURCE_NOT_READY");
 const report=parseVerifiedEyeMarketReport(raw,now);
 if(!report||report.upstreamStatus!=="CURRENT"||(report.status!=="READY"&&report.status!=="PARTIAL"))return unavailable("CURRENT_SOURCE_REQUIRED");
 if(report.observedAt>now||now-report.observedAt>180000)return unavailable("STALE_OR_FUTURE");
 if(report.markets.length<2)return unavailable("INSUFFICIENT_SAMPLE");
 const changes=report.markets.map(m=>m.change24hPct).sort((a,b)=>a-b);
 // Reject mathematically impossible or numerically unsafe price changes.
 if(changes.some(v=>!Number.isFinite(v)||v<=-100||v>1e9))return unavailable("INVALID_CHANGE");
 const count=changes.length;
 const down=changes.filter(v=>v<0).length,up=changes.filter(v=>v>0).length;
 const middle=Math.floor(count/2);
 const median=count%2?changes[middle]!:(changes[middle-1]!+changes[middle]!)/2;
 return {...base,state:"OBSERVED_SAMPLE" as const,reason:"DESCRIPTIVE_ONLY",observedAt:report.observedAt,
  breadth:{count,down,up,flat:count-down-up,medianChangePct:median,minChangePct:changes[0]!,maxChangePct:changes[count-1]!}};
}
