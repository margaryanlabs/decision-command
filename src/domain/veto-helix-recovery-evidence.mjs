import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const deny=reason=>({status:"BLOCKED",reason,evidence:null});
/** Advisory incident evidence only. A matching receipt is not independent proof of process termination. */
export function inspectHelixOrphanEvidence({store,custody,ownerId,jobId,receipt}={}){
 if(!id(ownerId)||!id(jobId)||!store?.read||!custody?.read)return deny("INVALID_REQUEST");
 try{
  const r=store.read(ownerId,jobId),c=custody.read(ownerId,jobId);
  if(!r||r.state.status!=="ORPHANED")return deny("NOT_ORPHANED");
  const s=r.state;
  if(!c||c.requestSha256!==s.requestSha256||c.request.expectedDatasetSha256!==s.datasetSha256||c.request.expectedPlanSha256!==s.planSha256||c.commandId!==r.events[0].command.commandId)return deny("CUSTODY_MISMATCH");
  const raw=JSON.stringify(receipt);if(!raw||Buffer.byteLength(raw)>8*1024*1024)return deny("INVALID_RECEIPT");
  const x=JSON.parse(raw),keys=["schema","jobId","requestSha256","status","reason","report","reportSha256","networkIsolationVerified","osSandboxVerified","holdoutAccessGranted","paperAuthorized","liveAuthorized","receiptSha256"];
  if(!x||Object.keys(x).length!==keys.length||!keys.every(k=>Object.hasOwn(x,k))||x.schema!=="HELIX_RESEARCH_JOB_RECEIPT_V1"||x.jobId!==s.workerJobId||x.requestSha256!==s.requestSha256||!keys.slice(7,12).every(k=>x[k]===false)||!sha(x.receiptSha256))return deny("INVALID_RECEIPT");
  const {receiptSha256,...body}=x;if(hash(body)!==receiptSha256)return deny("RECEIPT_DIGEST_MISMATCH");
  if(!["FAILED","TIMED_OUT","CANCELLED"].includes(x.status)||typeof x.reason!=="string"||!x.reason.length||x.reason.length>160||x.report!==null||x.reportSha256!==null)return deny("NON_FAILURE_RECEIPT");
  const e={schema:"HELIX_ORPHAN_EVIDENCE_V1",ownerId,jobId,stateVersion:r.version,stateHeadSha256:r.headSha256,requestSha256:s.requestSha256,workerJobId:s.workerJobId,leaseId:s.leaseId,attempt:s.attempt,receiptSha256,reportedStatus:x.status,reportedReason:x.reason,classification:"UNATTESTED_TERMINAL_RECEIPT",terminationVerified:false,retryAuthorized:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};
  return {status:"OBSERVED_ONLY",reason:"INDEPENDENT_TERMINATION_EVIDENCE_REQUIRED",evidence:Object.freeze({...e,evidenceSha256:hash(e)})};
 }catch{return deny("EVIDENCE_STORAGE_OR_INTEGRITY_ERROR");}
}
