/** A bounded current checkpoint, not an entire independently replayed history. */
type Row=Record<string,unknown>;
const record=(x:unknown):Row|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Row:null;
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const int=(x:unknown):x is number=>finite(x)&&Number.isSafeInteger(x);
const hour=(x:unknown):x is number=>int(x)&&x>=1e12&&x<=4102444800000&&x%3600000===0;
const hash=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const positive=(x:unknown):x is number=>finite(x)&&x>0;
const statuses=["CONFIRMED_CONDITION","INVALIDATED_CONDITION","EXPIRED_UNRESOLVED","INCONCLUSIVE_GAP","NO_DIRECTION"] as const;
type Status=typeof statuses[number];
type Entry={id:string;originEvidence:string;originMs:number;expiresMs:number;direction:"UP"|"DOWN"|"FLAT";status:Status|"ACTIVE";knownAt:number|null;confirmation:number|null;invalidation:number|null;observedClose:number|null;returnPct:number|null};
export type MemoryCheckpoint={entries:Entry[];observedMs:number;coverageStart:number;missingHours:number;activeCount:number;resolvedCount:number;evidenceId:string;previousEvidence:string|null;stale:boolean};
export function decodeMemoryCheckpoint(value:unknown,asset:string):MemoryCheckpoint|null{
 const p=record(value),c=record(p?.["context"]),m=record(p?.["checkpoint"]),counts=record(p?.["resolved_now"]);
 if(!p||!c||!m||!counts||c["instrument"]!==asset||c["venue"]!=="binance_us"||c["market_type"]!=="spot"||c["quote"]!=="USDT"||c["timeframe"]!=="1h"||
 (p["state"]!=="OBSERVED"&&p["state"]!=="HISTORICAL_STALE")||p["quality_claim"]!=="NOT_ESTABLISHED"||!hash(p["evidence_id"])||!hash(p["artifact_id"])||
 m["version"]!=="memory-checkpoint-view-v1"||m["scope"]!=="CHECKPOINT_ONLY"||m["historical_origins_independently_replayed"]!==false||m["evidence_id"]!==p["evidence_id"]||m["observed_ms"]!==p["observed_ms"])return null;
 const observed=p["observed_ms"],available=p["available_ms"],coverage=p["coverage_start_ms"],missing=p["missing_hours"],previous=m["previous_evidence_id"],active=m["active"],resolved=m["resolved"];
 if(!hour(observed)||!int(available)||available<observed||available>4102444800000||!hour(coverage)||coverage>observed||!int(missing)||missing<0||missing>(observed-coverage)/3600000||
 (previous!==null&&!hash(previous))||previous===p["evidence_id"]||(previous===null?coverage!==observed:coverage>=observed)||
 !Array.isArray(active)||!Array.isArray(resolved)||active.length>24||active.length+resolved.length>25||active.length!==p["active_count"]||
 Object.keys(counts).length!==statuses.length)return null;
 const entries:Entry[]=[],seen=new Set<string>(),hours=new Set<number>(),origins=new Set<string>();
 for(const [rows,isActive] of [[active,true],[resolved,false]] as const){
  for(const raw of rows){
   const r=record(raw);if(!r)return null;
   const id=r[isActive?"id":"hypothesis_id"],originEvidence=r["origin_evidence_id"],originMs=r["origin_ms"],expiresMs=r["expires_ms"],direction=r["direction"];
   if(!hash(id)||!hash(originEvidence)||!hour(originMs)||originMs<coverage||originMs>observed||!hour(expiresMs)||expiresMs!==originMs+24*3600000||
    (direction!=="UP"&&direction!=="DOWN"&&direction!=="FLAT")||seen.has(id)||hours.has(originMs)||origins.has(originEvidence)||
    (originMs===observed?originEvidence!==p["evidence_id"]:originEvidence===p["evidence_id"]||previous===null||originMs>observed-(missing+1)*3600000))return null;
   seen.add(id);hours.add(originMs);origins.add(originEvidence);
   const base:Pick<Entry,"id"|"originEvidence"|"originMs"|"expiresMs"|"direction">={id,originEvidence,originMs,expiresMs,direction};
   if(isActive){
    const known=r["known_at_ms"],confirm=r["confirmation"],invalidate=r["invalidation"],close=r["origin_close"];
    if(direction==="FLAT"||expiresMs<=observed||!int(known)||known<originMs||known>=originMs+2*3600000||!positive(confirm)||!positive(invalidate)||!positive(close)||
      (direction==="UP"?!(invalidate<=close&&close<=confirm):!(confirm<=close&&close<=invalidate))||
      (originMs<observed&&(missing>0||known>=observed)))return null;
    entries.push({...base,status:"ACTIVE",knownAt:known,confirmation:confirm,invalidation:invalidate,observedClose:null,returnPct:null});
   }else{
    const status=r["status"],close=r["observed_close"],pct=r["return_pct"];
    if(typeof status!=="string"||!statuses.includes(status as Status)||r["evaluation_evidence_id"]!==p["evidence_id"]||r["evaluated_ms"]!==observed||!positive(close)||!finite(pct)||
      (direction==="FLAT")!==(status==="NO_DIRECTION")||(originMs===observed&&status!=="NO_DIRECTION")||
      (status==="NO_DIRECTION"&&(originMs!==observed||pct!==0))||
      (originMs<observed&&missing>0&&status!=="INCONCLUSIVE_GAP")||
      (status==="EXPIRED_UNRESOLVED"&&expiresMs!==observed)||
      ((status==="CONFIRMED_CONDITION"||status==="INVALIDATED_CONDITION")&&observed>expiresMs))return null;
    entries.push({...base,status:status as Status,knownAt:null,confirmation:null,invalidation:null,observedClose:close,returnPct:pct});
   }
  }
 }
 if(!hours.has(observed)||statuses.some(s=>counts[s]!==entries.filter(e=>e.status===s).length))return null;
 return {entries:entries.sort((a,b)=>b.originMs-a.originMs),observedMs:observed,coverageStart:coverage,missingHours:missing,activeCount:active.length,resolvedCount:resolved.length,evidenceId:p["evidence_id"],previousEvidence:previous,stale:p["state"]==="HISTORICAL_STALE"};
}

export const MEMORY_FILTERS=["ALL","ACTIVE",...statuses] as const;
export type MemoryFilter=typeof MEMORY_FILTERS[number];
export type ReviewAction="RESTORE_OBSERVATION_COVERAGE"|"REVIEW_INVALIDATED_HYPOTHESES"|"REVIEW_UNRESOLVED_HORIZON"|"REVIEW_CONFIRMATIONS_WITH_CONTROLS"|"AWAIT_NEXT_VERIFIED_CLOSE";
export function memoryOutcomeCounts(checkpoint:MemoryCheckpoint):Record<MemoryFilter,number>{
 const counts:Record<MemoryFilter,number>={ALL:checkpoint.entries.length,ACTIVE:0,CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0};
 for(const e of checkpoint.entries)counts[e.status]++;
 return counts;
}
export function memoryEntries(checkpoint:MemoryCheckpoint,filter:MemoryFilter){
 return checkpoint.entries.filter(e=>filter==="ALL"||e.status===filter);
}
/** Only display the existing server review if every field agrees with the validated checkpoint. */
export function readAdaptiveReview(value:unknown,checkpoint:MemoryCheckpoint):ReviewAction[]|null{
 const r=record(value),counts=record(r?.["counts"]),actual=memoryOutcomeCounts(checkpoint);
 if(!r||!counts||r["version"]!=="adaptive-review-v1"||r["scope"]!=="CHECKPOINT_ONLY"||
 r["evidence_id"]!==checkpoint.evidenceId||r["observed_ms"]!==checkpoint.observedMs||r["missing_hours"]!==checkpoint.missingHours||
 r["historical_origins_independently_replayed"]!==false||r["predictive_skill"]!=="NOT_ESTABLISHED"||r["calibrated_probability"]!==null||
 r["parameter_update"]!==false||r["training_performed"]!==false||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||
 Object.keys(counts).length!==statuses.length||!statuses.every(s=>counts[s]===actual[s]))return null;
 const expected:ReviewAction[]=[];
 if(checkpoint.missingHours||actual.INCONCLUSIVE_GAP)expected.push("RESTORE_OBSERVATION_COVERAGE");
 if(actual.INVALIDATED_CONDITION)expected.push("REVIEW_INVALIDATED_HYPOTHESES");
 if(actual.EXPIRED_UNRESOLVED)expected.push("REVIEW_UNRESOLVED_HORIZON");
 if(actual.CONFIRMED_CONDITION)expected.push("REVIEW_CONFIRMATIONS_WITH_CONTROLS");
 expected.push("AWAIT_NEXT_VERIFIED_CLOSE");
 const actions=r["next_actions"];
 if(!Array.isArray(actions)||actions.length!==expected.length||!expected.every((a,i)=>a===actions[i]))return null;
 return expected;
}
