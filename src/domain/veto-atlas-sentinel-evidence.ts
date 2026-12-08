import {verifyEyeCrossMarketRelationship} from "./eye-cross-market-relationship.ts";

/** Existing Eye statistics, not a SENTINEL feature receipt. */
export function atlasSentinelPairEvidence(raw:unknown,base:string,peer:string,now:number){
 const boundary={component:"MCI" as const,admission:"NOT_ADMITTED" as const,score:null,probability:null,tradeAuthorized:false as const,causalClaim:false as const};
 const unavailable=(reason:string)=>({...boundary,state:"UNAVAILABLE" as const,reason,reference:null});
 if(!Number.isSafeInteger(now)||now<=0)return unavailable("INVALID_CLOCK");
 const v=verifyEyeCrossMarketRelationship(raw,base,peer,now);
 if(!v||(v.status!=="OBSERVED"&&v.status!=="PARTIAL")||v.observedAt<=0||v.observedAt>now||v.lastAlignedCloseAt===null)return unavailable("CURRENT_PAIR_REQUIRED");
 const recent=v.windows.recent24h,previous=v.windows.previous24h;
 if(recent.status!=="MEASURED"||recent.correlation===null)return unavailable("UNDEFINED_CORRELATION");
 return {...boundary,state:"PAIR_REFERENCE" as const,reason:recent.jointDown?"CONSTITUENT_RECEIPTS_AND_RIGHTS_REQUIRED":"CONSTITUENT_RECEIPTS_AND_JOINT_DOWN_FREQUENCY_REQUIRED",
 reference:{source:v.source,instrumentType:v.instrumentType,base:v.base,peer:v.peer,observedAt:v.observedAt,lastAlignedCloseAt:v.lastAlignedCloseAt,
 recent:{samples:recent.samples,correlation:recent.correlation,jointDown:recent.jointDown?{count:recent.jointDown.count,frequency:recent.jointDown.frequency}:null},previous:{samples:previous.samples,correlation:previous.correlation,jointDown:previous.jointDown?{count:previous.jointDown.count,frequency:previous.jointDown.frequency}:null},
 difference24h:v.difference24h,methodology:v.methodology}};
}
