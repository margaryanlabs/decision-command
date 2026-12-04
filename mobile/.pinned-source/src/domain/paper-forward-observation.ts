/**
 * Type-safe, read-only projection of the owner-scoped Supabase RPC receipt.
 * No side effects. A receipt does not certify a forward-tested trading edge.
 */
export type PaperForwardStatus="NOT_REGISTERED"|"OBSERVING"|"WINDOW_FINISHED"|
 "PARAMETER_DRIFT"|"RUN_NOT_ACTIVE";
export type PaperForwardDay={
 day_index:number;start_at:string;expected_minutes:number;
 marks:number;buys:number;closes:number;
};
export type PaperForwardProjection={
 status:PaperForwardStatus;run_id:string;
 study_id?:string;symbol?:string;strategy?:string;
 locked_at?:string;begins_at?:string;expires_at?:string;
 observed_marks?:number;expected_minutes?:number;
 post_lock_paired_closes?:number;post_lock_orphan_closes?:number;
 unique_close_days?:number;paired_net_pnl_usd?:number;required_closes?:number;
 parameter_drift_now?:boolean;ever_parameter_drift?:boolean;
 first_parameter_drift_at?:string|null;
 first_parameter_drift_reason?:string|null;
 days?:PaperForwardDay[];
 independently_validated?:false;
 real_trading_authority?:false;scope?:string;
};
const states=new Set<PaperForwardStatus>([
 "NOT_REGISTERED","OBSERVING","WINDOW_FINISHED","PARAMETER_DRIFT","RUN_NOT_ACTIVE",
]);
const requiredCounts=[
 "observed_marks","expected_minutes","post_lock_paired_closes",
 "post_lock_orphan_closes","unique_close_days","required_closes",
] as const;
const num=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const utc=(v:unknown):v is string=>typeof v==="string"&&v.length>=20&&
 Number.isFinite(Date.parse(v));
export function parsePaperForwardStatus(raw:unknown,runId:string):PaperForwardProjection|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const x=raw as Record<string,unknown>;
 if(x["run_id"]!==runId||!states.has(x["status"] as PaperForwardStatus))return null;
 if(x["status"]==="NOT_REGISTERED"){
  if(Object.keys(x).some(k=>!["status","run_id"].includes(k)))return null;
  return {status:"NOT_REGISTERED",run_id:runId};
 }
 if(typeof x["study_id"]!=="string"||x["study_id"].length<8||
  typeof x["symbol"]!=="string"||typeof x["strategy"]!=="string"||
  !utc(x["locked_at"])||!utc(x["begins_at"])||!utc(x["expires_at"])||
  Date.parse(x["locked_at"])>=Date.parse(x["begins_at"])||
  Date.parse(x["begins_at"])>=Date.parse(x["expires_at"])||
  x["independently_validated"]!==false||x["real_trading_authority"]!==false||
  x["scope"]!=="FORWARD_WINDOW_PAPER_ONLY")return null;
 for(const key of requiredCounts){
  if(!num(x[key])||!Number.isSafeInteger(x[key])||x[key]<0)return null;
 }
 if(x["required_closes"]!==30||!num(x["paired_net_pnl_usd"])||
  x["parameter_drift_now"]!==true&&x["parameter_drift_now"]!==false)return null;
 if(typeof x["ever_parameter_drift"]!=="boolean"||
     x["first_parameter_drift_at"]!==null&&!utc(x["first_parameter_drift_at"])||
     x["first_parameter_drift_reason"]!==null&&
       (typeof x["first_parameter_drift_reason"]!=="string"||
       x["first_parameter_drift_reason"].length>64)||
     (x["first_parameter_drift_at"]!==null&&!x["ever_parameter_drift"])||
     !Array.isArray(x["days"])||x["days"].length!==14)return null;
 const allDays=x["days"] as unknown[];
 for(let i=0;i<allDays.length;i++){
   const d=allDays[i];
   if(!d||typeof d!=="object"||Array.isArray(d))return null;
   const day=d as Record<string,unknown>;
   if(day["day_index"]!==i||!utc(day["start_at"])||
      Date.parse(day["start_at"])!==Date.parse(x["begins_at"])+i*86_400_000)return null;
   for(const k of ["expected_minutes","marks","buys","closes"]){
     if(!num(day[k])||!Number.isSafeInteger(day[k])||day[k]<0||day[k]>1440)return null;
   }
   // The first/current minute can have a fresh mark before its full minute
   // elapses; no future-day backfill or fabricated execution count.
   if(Number(day["marks"])>Number(day["expected_minutes"])+1||
      Number(day["buys"])+Number(day["closes"])>Number(day["expected_minutes"])+1)return null;
 }
 if(Number(x["post_lock_paired_closes"])>Number(x["expected_minutes"])*60)return null;
 // For the fixed paper worker there are at most two executions per minute.
 if(Number(x["post_lock_orphan_closes"])>Number(x["expected_minutes"])*60)return null;
 return x as PaperForwardProjection;
}
export function forwardMilestones(study:PaperForwardProjection):{
 observedCoveragePct:number|null;closedProgressPct:number;
 evidenceReady:boolean;noFutureAuthority:true;
}{
 const minutes=study.expected_minutes??0;
 const covered=study.observed_marks??0;
 const completed=study.post_lock_paired_closes??0;
 const target=study.required_closes??30;
 const observedCoveragePct=minutes>0?Math.max(0,Math.min(100,covered/minutes*100)):null;
 const closedProgressPct=target>0?Math.max(0,Math.min(100,completed/target*100)):0;
 return {
  observedCoveragePct,closedProgressPct,
  // Never claim evidence as independently confirmed. Only completed
  // prospective observations with no current parameter drift are counted.
  evidenceReady:study.status==="WINDOW_FINISHED"&&
   study.parameter_drift_now===false&&study.ever_parameter_drift===false&&completed>=30&&
   (study.unique_close_days??0)>=7&&(study.post_lock_orphan_closes??1)===0&&
   observedCoveragePct!==null&&observedCoveragePct>=95,
  noFutureAuthority:true,
 };
}
