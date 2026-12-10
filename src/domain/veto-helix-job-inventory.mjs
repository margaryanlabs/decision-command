import {DatabaseSync} from "node:sqlite";
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const blocked=reason=>({status:"BLOCKED",reason,items:[],nextCursor:null});
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
/** Local owner-filtered read model; not authentication or an atomic cross-connection snapshot. */
export function openHelixJobInventory(path,{recovery,journal,isLocalPending,clock=Date.now}={}){
 if(!recovery?.inspect||!journal?.read||typeof isLocalPending!=="function"||typeof clock!=="function")throw Error("INVALID_INVENTORY_DEPENDENCIES");
 const db=new DatabaseSync(path,{readOnly:true});let keys;
 try{db.exec("PRAGMA busy_timeout=3000; PRAGMA query_only=ON");keys=db.prepare(`SELECT job FROM (SELECT job FROM research_jobs WHERE owner=? AND job>? UNION SELECT job FROM research_requests WHERE owner=? AND job>? UNION SELECT job FROM research_evidence WHERE owner=? AND job>?) ORDER BY job COLLATE BINARY LIMIT ?`);}catch(e){db.close();throw e;}
 function list(owner,{after=null,limit=8}={}){
  if(!id(owner)||(after!==null&&!id(after))||!Number.isSafeInteger(limit)||limit<1||limit>16)return blocked("INVALID_INVENTORY_QUERY");
  try{
   const at=clock();if(!Number.isSafeInteger(at)||at<=0)return blocked("INVALID_INVENTORY_CLOCK");
   const cursor=after??"",rows=keys.all(owner,cursor,owner,cursor,owner,cursor,limit+1);
   if(rows.some(r=>!id(r.job)))return blocked("INVALID_STORED_JOB_ID");
   const items=rows.slice(0,limit).map(({job})=>{
    const x=recovery.inspect(owner,job),r=x.record,s=r?.state;
    let diagnosis,localPending=false,evidenceStatus="ABSENT",evidenceSha256=null;
    if(x.status==="STAGED")diagnosis="STAGED_EXPLICIT_CREATE_REQUIRED";
    else if(x.status!=="MATCHED")diagnosis="INTEGRITY_REVIEW_REQUIRED";
    else if(["RUNNING","STOPPING"].includes(s.status)){
     localPending=isLocalPending(owner,job,s.workerJobId,s.leaseId)===true;
     diagnosis=at>=s.leaseUntil?"EXPIRED_LEASE_RECONCILE_REQUIRED":localPending?"LOCAL_SETTLEMENT_PENDING":"UNTRACKED_LEASE_WAIT_OR_RECONCILE";
    }else if(s.status==="ORPHANED")diagnosis="ORPHANED_NO_REPLAY";
    else if(s.status==="QUEUED")diagnosis="QUEUED_EXPLICIT_DISPATCH_REQUIRED";
    else diagnosis="TERMINAL";
    try{const e=journal.read(owner,job);if(e){evidenceStatus="OBSERVED_ONLY";evidenceSha256=e.recordSha256;}}catch{evidenceStatus="INTEGRITY_ERROR";diagnosis="INTEGRITY_REVIEW_REQUIRED";}
    return {jobId:job,inspectionStatus:x.status,reason:x.reason??null,jobStatus:s?.status??null,version:r?.version??null,stateHeadSha256:r?.headSha256??null,attempt:s?.attempt??null,leaseUntil:s?.leaseUntil??null,localPending,diagnosis,evidenceStatus,evidenceSha256,retryAuthorized:false};
   });
   return freeze({status:"READ",ownerId:owner,observedAt:at,items,nextCursor:rows.length>limit?items.at(-1).jobId:null,consistentSnapshot:false,authenticationVerified:false,automaticExecution:false,paperAuthorized:false,liveAuthorized:false});
  }catch{return blocked("INVENTORY_STORAGE_OR_INTEGRITY_ERROR");}
 }
 return Object.freeze({list,close:()=>db.close()});
}
