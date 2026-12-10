import {createHash,randomUUID} from "node:crypto";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const keys=["operation","manifest","rows","expectedDatasetSha256","planInput","config","expectedPlanSha256"];
function snapshot(q){try{const raw=JSON.stringify(q);if(!raw||Buffer.byteLength(raw)>4*1024*1024)return null;const x=JSON.parse(raw);return x&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))&&x.operation==="SYNTHETIC_SENSITIVITY"&&x.manifest?.datasetKind==="SYNTHETIC"&&Array.isArray(x.rows)&&x.rows.length>0&&x.rows.length<=20000&&sha(x.expectedDatasetSha256)&&sha(x.expectedPlanSha256)?x:null;}catch{return null;}}
const blocked=(reason,record=null)=>({status:"BLOCKED",reason,record});
/** Trusted local caller only. No authorization, automatic replay, or production execution. */
export function createHelixResearchDispatch({store,orchestrator,clock=Date.now,evidenceJournal=null}={}){
 if(!store?.apply||!store?.read||!orchestrator?.submit||!orchestrator?.cancel||!orchestrator?.snapshot||typeof clock!=="function")throw Error("INVALID_DISPATCH_DEPENDENCIES");
 if(evidenceJournal!==null&&(typeof evidenceJournal?.record!=="function"||typeof orchestrator.closeObservation!=="function"))throw Error("INVALID_EVIDENCE_DEPENDENCIES");
 const active=new Map();let lastWall=0;
 const read=(owner,job)=>store.read(owner,job);
 function tick(r){const now=clock(),last=r?.events.at(-1)?.command.at??0;if(!Number.isSafeInteger(now)||now<=0||now<lastWall||last-now>24)return null;lastWall=now;return Math.max(now,last+1);}
 function append(r,action,fields={},commandId=randomUUID()){
  const at=tick(r);return at===null?blocked("CLOCK_INVALID",r):store.apply(r.ownerId,r.jobId,r.version,r.headSha256,{commandId,at,action,...fields});
 }
 function guard(owner,job,fn){if(!id(owner)||!id(job))return blocked("INVALID_ID");try{return fn();}catch{return blocked("STORAGE_OR_DISPATCH_ERROR");}}
 function create(owner,job,request,commandId){return guard(owner,job,()=>{
  const q=snapshot(request);if(!q||!id(commandId))return blocked("INVALID_REQUEST");
  const prior=read(owner,job),digest=hash(q);
  if(prior){const c=prior.events[0].command;return c.commandId===commandId&&c.requestSha256===digest?{status:"DUPLICATE",record:prior}:blocked("JOB_ALREADY_EXISTS",prior);}
  const at=tick(null);return at===null?blocked("CLOCK_INVALID"):store.apply(owner,job,0,null,{commandId,at,action:"CREATE",requestSha256:digest,datasetSha256:q.expectedDatasetSha256,planSha256:q.expectedPlanSha256});
 });}
 function reconcile(owner,job){return guard(owner,job,()=>{
  const r=read(owner,job);if(!r)return blocked("JOB_NOT_FOUND");
  if(!["RUNNING","STOPPING"].includes(r.state.status))return {status:"UNCHANGED",record:r};
  const at=tick(r);if(at===null)return blocked("CLOCK_INVALID",r);
  if(at<r.state.leaseUntil)return {status:"UNCHANGED",record:r};
  const result=append(r,"EXPIRE");if(result.status==="RECORDED"&&active.has(r.state.workerJobId))orchestrator.cancel(r.state.workerJobId);return result;
 });}
 // Evidence is advisory and must never change the durable job result.
 function capture(outcome,owner,job,workerJobId,leaseId,receipt){
  const r=outcome.record;if(!evidenceJournal||r?.state.status!=="ORPHANED"||r.state.workerJobId!==workerJobId||r.state.leaseId!==leaseId)return outcome;
  let incident;try{
   const observation=orchestrator.closeObservation(workerJobId);
   const result=evidenceJournal.record(owner,job,receipt,observation);
   incident=["RECORDED","DUPLICATE"].includes(result?.status)&&sha(result.record?.recordSha256)?{status:result.status,recordSha256:result.record.recordSha256}:{status:"BLOCKED",reason:typeof result?.reason==="string"&&/^[A-Z_]{1,80}$/.test(result.reason)?result.reason:"EVIDENCE_CAPTURE_FAILED"};
  }catch{incident={status:"BLOCKED",reason:"EVIDENCE_CAPTURE_FAILED"};}
  return {...outcome,incident};
 }
 function dispatch(owner,job,request,{timeoutMs=10000}={}){return guard(owner,job,()=>{
  const r=read(owner,job),q=snapshot(request);if(!r)return blocked("JOB_NOT_FOUND");
  if(r.state.status!=="QUEUED")return blocked("NOT_QUEUED",r);
  if(!q||hash(q)!==r.state.requestSha256||q.expectedDatasetSha256!==r.state.datasetSha256||q.expectedPlanSha256!==r.state.planSha256)return blocked("REQUEST_IDENTITY_MISMATCH",r);
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>12000)return blocked("INVALID_TIMEOUT",r);
  const s=orchestrator.snapshot();if(active.size>=2||s.jobs.length>=s.capacity)return blocked("DISPATCH_CAPACITY",r);
  const at=tick(r);if(at===null||!Number.isSafeInteger(at+15000))return blocked("CLOCK_INVALID",r);
  const workerJobId=randomUUID(),leaseId=randomUUID();
  const claim=store.apply(owner,job,r.version,r.headSha256,{commandId:randomUUID(),at,action:"CLAIM",workerJobId,leaseId,leaseUntil:at+15000});
  if(claim.status!=="RECORDED")return claim;
  let submission;try{submission=orchestrator.submit(workerJobId,q,{timeoutMs});}catch{return blocked("SUBMISSION_UNCERTAIN_RECONCILE_LEASE",claim.record);}
  if(!submission?.accepted||submission.requestSha256!==r.state.requestSha256){if(submission?.accepted)orchestrator.cancel(workerJobId);return blocked("SUBMISSION_UNCERTAIN_RECONCILE_LEASE",claim.record);}
  active.set(workerJobId,{owner,job,leaseId});
  const result=Promise.resolve(submission.result).then(receipt=>guard(owner,job,()=>{
   const current=read(owner,job);if(!current||current.state.leaseId!==leaseId||current.state.workerJobId!==workerJobId||!["RUNNING","STOPPING"].includes(current.state.status))return capture(blocked("STALE_RECEIPT",current),owner,job,workerJobId,leaseId,receipt);
   const now=tick(current);if(now===null)return blocked("CLOCK_INVALID",current);
   if(now>=current.state.leaseUntil)return capture(reconcile(owner,job),owner,job,workerJobId,leaseId,receipt);
   return append(current,"FINISH",{leaseId,receipt});
  }),()=>blocked("WORKER_RESULT_UNCERTAIN_RECONCILE_LEASE")).finally(()=>active.delete(workerJobId));
  return {status:"DISPATCHED",record:claim.record,result};
 });}
 function cancel(owner,job){return guard(owner,job,()=>{
  const r=read(owner,job);if(!r)return blocked("JOB_NOT_FOUND");
  if(r.state.status==="QUEUED")return append(r,"CANCEL");
  if(r.state.status!=="RUNNING")return blocked("NOT_CANCELLABLE",r);
  const now=tick(r);if(now===null)return blocked("CLOCK_INVALID",r);if(now>=r.state.leaseUntil)return reconcile(owner,job);
  const a=active.get(r.state.workerJobId);if(!a||a.owner!==owner||a.job!==job||a.leaseId!==r.state.leaseId)return blocked("WORKER_NOT_OWNED_BY_DISPATCH",r);
  const updated=append(r,"CANCEL");if(updated.status!=="RECORDED")return updated;
  return {...updated,cancellationRequested:orchestrator.cancel(r.state.workerJobId)};
 });}
 function retry(owner,job){return guard(owner,job,()=>{const r=read(owner,job);return r?append(r,"RETRY"):blocked("JOB_NOT_FOUND");});}
 return Object.freeze({create,dispatch,cancel,reconcile,retry,read:(owner,job)=>guard(owner,job,()=>({status:"READ",record:read(owner,job)}))});
}
