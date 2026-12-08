import {openHelixResearchStateStore} from "./veto-helix-research-state.mjs";
import {openHelixResearchCustody,createHelixResearchRecovery} from "./veto-helix-research-custody.mjs";
import {createHelixResearchOrchestrator} from "./veto-helix-research-orchestrator.mjs";
import {createHelixResearchDispatch} from "./veto-helix-research-dispatch.mjs";
import {openHelixEvidenceJournal} from "./veto-helix-evidence-journal.mjs";
import {openHelixJobInventory} from "./veto-helix-job-inventory.mjs";
const blocked=reason=>({status:"BLOCKED",reason,record:null});
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
/** Trusted local single-runtime composition. No server auth, scheduler or restart execution. */
export function openHelixResearchRuntime(path,{concurrency=1,clock=Date.now}={}){
 if(typeof path!=="string"||!path.trim()||path===":memory:"||typeof clock!=="function")throw Error("INVALID_RUNTIME_CONFIG");
 const orchestrator=createHelixResearchOrchestrator({concurrency});
 const pending=new Map(),recent=[];let phase="OPEN",shutdownTask=null;
 let store,custody,journal,recovery,inventory;
 try{
  store=openHelixResearchStateStore(path);custody=openHelixResearchCustody(path);
  journal=openHelixEvidenceJournal(path,{store,custody});
  const dispatch=createHelixResearchDispatch({store,orchestrator,clock,evidenceJournal:journal});
  recovery=createHelixResearchRecovery({custody,dispatch});
  inventory=openHelixJobInventory(path,{recovery,journal,clock,isLocalPending:(owner,job,worker,lease)=>{const p=pending.get(worker);return !!p&&p.owner===owner&&p.job===job&&p.leaseId===lease;}});
 }catch(error){for(const r of [inventory,journal,custody,store])try{r?.close();}catch{}throw error;}
 const remember=x=>{recent.push(freeze(x));if(recent.length>16)recent.shift();};
 function summary(ownerId,jobId,workerJobId,outcome){return {ownerId,jobId,workerJobId,status:outcome?.status??"UNKNOWN",reason:outcome?.reason??null,jobStatus:outcome?.record?.state?.status??null,incident:outcome?.incident??null};}
 function call(method,args,readOnly=false){
  if(phase!=="OPEN"&&!(readOnly&&phase==="DRAINING"))return blocked("RUNTIME_"+phase);
  try{return recovery[method](...args);}catch{return blocked("RUNTIME_OPERATION_FAILED");}
 }
 function dispatch(owner,job,options){
  const x=call("dispatch",[owner,job,options]);
  if(x.status!=="DISPATCHED"){
   if(x.reason==="SUBMISSION_UNCERTAIN_RECONCILE_LEASE")remember(summary(owner,job,x.record?.state.workerJobId??null,x));
   return x;
  }
  const worker=x.record.state.workerJobId;
  const result=Promise.resolve(x.result).catch(()=>blocked("SETTLEMENT_FAILED")).then(outcome=>{remember(summary(owner,job,worker,outcome));return outcome;}).finally(()=>pending.delete(worker));
  pending.set(worker,{owner,job,leaseId:x.record.state.leaseId,result});return {...x,result};
 }
 function snapshot(){const o=orchestrator.snapshot();return freeze({phase,pending:pending.size,activeChildren:o.active,queuedWorkers:o.queued,workerJournalUsed:o.jobs.length,workerJournalCapacity:o.capacity,recent:[...recent],authenticationVerified:false,paperAuthorized:false,liveAuthorized:false});}
 function readEvidence(owner,job){if(!["OPEN","DRAINING"].includes(phase))return blocked("RUNTIME_"+phase);if(!id(owner)||!id(job))return blocked("INVALID_ID");try{const r=journal.read(owner,job);return {status:r?"FOUND":"NOT_FOUND",record:r};}catch{return blocked("EVIDENCE_STORAGE_OR_INTEGRITY_ERROR");}}
 function shutdown({mode="DRAIN",timeoutMs=15000}={}){
  if(!["DRAIN","CANCEL"].includes(mode)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>30000)return Promise.resolve(blocked("INVALID_SHUTDOWN_OPTIONS"));
  if(phase==="CLOSED")return Promise.resolve({status:"CLOSED",snapshot:snapshot()});
  if(phase==="CLOSE_FAILED")return Promise.resolve(blocked("RUNTIME_CLOSE_FAILED"));
  if(shutdownTask)return Promise.resolve(blocked("SHUTDOWN_IN_PROGRESS"));
  phase="DRAINING";
  shutdownTask=(async()=>{
   const cancellation=[];
   if(mode==="CANCEL")for(const [worker,p] of pending){const x=recovery.cancel(p.owner,p.job);cancellation.push({workerJobId:worker,status:x.status,reason:x.reason??null,cancellationRequested:x.cancellationRequested??false});}
   let timer;try{
    await Promise.race([Promise.allSettled([...pending.values()].map(p=>p.result)),new Promise(resolve=>{timer=setTimeout(resolve,timeoutMs);})]);
   }finally{clearTimeout(timer);}
   const o=orchestrator.snapshot();
   if(pending.size||o.active||o.queued)return {status:"DRAINING",reason:"WORK_REMAINS",cancellation,snapshot:snapshot()};
   let failed=false;for(const resource of [inventory,journal,custody,store])try{resource.close();}catch{failed=true;}
   phase=failed?"CLOSE_FAILED":"CLOSED";
   return {status:phase,cancellation,snapshot:snapshot()};
  })().finally(()=>{shutdownTask=null;});
  return shutdownTask;
 }
 return Object.freeze({create:(...a)=>call("create",a),resumeCreation:(...a)=>call("resumeCreation",a),inspect:(...a)=>call("inspect",a,true),dispatch,cancel:(...a)=>call("cancel",a),retry:(...a)=>call("retry",a),reconcile:(...a)=>call("reconcile",a),readEvidence,listJobs:(owner,options)=>["OPEN","DRAINING"].includes(phase)?inventory.list(owner,options):blocked("RUNTIME_"+phase),snapshot,shutdown});
}
