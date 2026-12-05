/**
 * A trust assessment for the existing PUBLIC VETO model-readout MCP tool.
 * A healthy worker is NOT a published directional observation. Both are
 * separate from a verified exchange quote, a recommendation, or trade authority.
 */
import { ADMISSION_MAX_AGE_MS, HEARTBEAT_MAX_AGE_MS, SAFETY_MAX_AGE_MS, MAX_CLOCK_SKEW_MS, evidenceFresh, timestampMs } from "./evidence-freshness.ts";

export type VetoMcpReadoutVerdict =
  "RECENT" | "NO_ADMISSION" | "EXPIRED" | "INSUFFICIENT" | "UNAVAILABLE";
type Obj=Record<string,unknown>;
const record=(v:unknown):v is Obj=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const stamped=(v:unknown):number|null=>timestampMs(v);
const ACTIONS=new Set(["WAIT","VETO","ENTER_LONG","ENTER_SHORT"]);
const valid=(stamp:unknown,now:number,max:number,expiresAt?:unknown)=>
  evidenceFresh(stamp,now,max,expiresAt);

export function assessVetoMcpReadout(
  packet:unknown, nowMs=Date.now(),
  expectedSymbol="BTC",
):{verdict:VetoMcpReadoutVerdict;asOf:string|null;expiresAt:string|null;publishedObservationCount:number;reason:string}{
  const fail=(verdict:VetoMcpReadoutVerdict,reason:string,asOf:string|null=null)=>({
    verdict,asOf,expiresAt:null,publishedObservationCount:0,reason,
  });
  if(!record(packet)||!Number.isFinite(nowMs)||nowMs<=0||
      packet["kind"]!=="VETO_PUBLIC_READOUT_V1"||
      packet["requestedSymbol"]!==expectedSymbol||
      packet["source"]!=="VETO_PUBLIC_READ_MODELS"||
      packet["authorizesTrade"]!==false||
      packet["liveExchangeQuoteVerified"]!==false||
      packet["verifiedLiveTradeDecisionAvailable"]!==false)
    return fail("UNAVAILABLE","READOUT_IDENTITY_OR_AUTHORITY_FLAGS_INVALID");
  const checkedAt=packet["checkedAt"];
  const checkedMs=stamped(checkedAt);
  if(checkedMs===null)return fail("UNAVAILABLE","READOUT_TIMESTAMP_INVALID");
  const stamp=checkedAt as string;
  if(checkedMs>nowMs+MAX_CLOCK_SKEW_MS || nowMs-checkedMs>30_000)
    return fail("EXPIRED","READOUT_SNAPSHOT_EXPIRED",stamp);
  const heartbeat=record(packet["heartbeat"])?packet["heartbeat"]:null;
  const state=record(packet["marketState"])?packet["marketState"]:null;
  const safety=record(packet["marketSafety"])?packet["marketSafety"]:null;
  const gates=packet["sourceVerified"]===true &&
    heartbeat?.["verified"]===true&&valid(heartbeat["observedAt"],nowMs,HEARTBEAT_MAX_AGE_MS)&&
    state?.["verified"]===true&&valid(state["asOf"],nowMs,SAFETY_MAX_AGE_MS)&&
    safety?.["verified"]===true&&valid(safety["asOf"],nowMs,SAFETY_MAX_AGE_MS);
  if(!gates)return fail("INSUFFICIENT","PUBLIC_SOURCE_VERIFICATION_INCOMPLETE",stamp);
  const admissions=packet["publishedModelAdmissions"];
  if(!Array.isArray(admissions)||admissions.length>2)
    return fail("UNAVAILABLE","INVALID_PUBLIC_ADMISSION_ARRAY",stamp);
  if(admissions.length===0)
    return fail("NO_ADMISSION","PUBLIC_SOURCE_VERIFIED_NO_CURRENT_MODEL_ADMISSION",stamp);
  const visibleAdmissions=admissions.filter(row=>record(row)&&row["publishedAction"]!==null);
  if(visibleAdmissions.length===0)
    return fail("NO_ADMISSION","PUBLIC_DIRECTIONAL_ACTION_SUPPRESSED",stamp);
  let earliestExpiry=Infinity;
  for(const item of visibleAdmissions){
    if(!record(item) || (item["direction"]!=="long"&&item["direction"]!=="short")||
      typeof item["publishedAction"]!=="string"||!ACTIONS.has(item["publishedAction"])||
      ((item["publishedAction"]==="ENTER_LONG"&&item["direction"]!=="long")||
       (item["publishedAction"]==="ENTER_SHORT"&&item["direction"]!=="short"))||
      item["suppressedDirectionalAction"]===true||stamped(item["expiresAt"])===null||
      !valid(item["asOf"],nowMs,ADMISSION_MAX_AGE_MS,item["expiresAt"])||
      typeof item["modelVersion"]!=="string"||
      typeof item["confidenceOfModelPct"]!=="number"||!Number.isFinite(item["confidenceOfModelPct"])||
      item["confidenceOfModelPct"]<0||item["confidenceOfModelPct"]>100 ||
      typeof item["evidenceCoveragePct"]!=="number"||!Number.isFinite(item["evidenceCoveragePct"])||
      item["evidenceCoveragePct"]<0||item["evidenceCoveragePct"]>100)
      return fail("EXPIRED","PUBLIC_MODEL_ADMISSION_INVALID_OR_EXPIRED",stamp);
    earliestExpiry=Math.min(earliestExpiry,stamped(item["expiresAt"])??0,
      (stamped(item["asOf"])??0)+ADMISSION_MAX_AGE_MS);
  }
  const boundedExpire=Math.min(earliestExpiry,checkedMs+30_000,
    (stamped(heartbeat?.["observedAt"])??0)+HEARTBEAT_MAX_AGE_MS,
    (stamped(safety?.["asOf"])??0)+SAFETY_MAX_AGE_MS,
    (stamped(state?.["asOf"])??0)+SAFETY_MAX_AGE_MS);
  if(boundedExpire<=nowMs)return fail("EXPIRED","PUBLIC_MODEL_ADMISSION_INVALID_OR_EXPIRED",stamp);
  return {
    verdict:"RECENT",asOf:stamp,expiresAt:new Date(boundedExpire).toISOString(),
    publishedObservationCount:visibleAdmissions.length,
    reason:"RECENT_SOURCE_GATED_PUBLIC_MODEL_OBSERVATIONS_ONLY",
  };
}
