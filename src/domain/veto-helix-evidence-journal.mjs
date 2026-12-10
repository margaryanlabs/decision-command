import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {inspectHelixOrphanEvidence} from "./veto-helix-recovery-evidence.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const MAX_RECORDS=32,MAX_BYTES=8192;
const blocked=reason=>({status:"BLOCKED",reason,record:null});
function observationMatches(o,e){
 const keys=["schema","jobId","requestSha256","receiptSha256","exitCode","signal","classification","independentTerminationVerified","observationSha256"];
 if(!o||Object.keys(o).length!==keys.length||!keys.every(k=>Object.hasOwn(o,k))||o.schema!=="HELIX_LOCAL_CHILD_CLOSE_V1"||o.jobId!==e.workerJobId||o.requestSha256!==e.requestSha256||o.receiptSha256!==e.receiptSha256||o.classification!=="LOCAL_SUPERVISOR_OBSERVATION"||o.independentTerminationVerified!==false)return false;
 if(!((Number.isSafeInteger(o.exitCode)&&o.exitCode>=0&&o.signal===null)||(o.exitCode===null&&typeof o.signal==="string"&&/^SIG[A-Z0-9]{1,24}$/.test(o.signal))))return false;
 const {observationSha256,...body}=o;return hash(body)===observationSha256;
}
/** Local immutable incident snapshot. An observation is caller-supplied, not attested.
 * No state writes, process recovery, permission grant, or retry authorization. */
export function openHelixEvidenceJournal(path,{store,custody}={}){
 if(!store?.read||!custody?.read)throw Error("INVALID_JOURNAL_DEPENDENCIES");
 const db=new DatabaseSync(path);db.exec("PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS research_evidence(owner TEXT NOT NULL,job TEXT NOT NULL,digest TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(owner,job)) STRICT");
 const select=db.prepare("SELECT digest,payload FROM research_evidence WHERE owner=? AND job=?"),insert=db.prepare("INSERT INTO research_evidence VALUES(?,?,?,?)"),count=db.prepare("SELECT COUNT(*) AS n FROM research_evidence");
 function build(owner,job,receipt,observation){
  const observed=inspectHelixOrphanEvidence({store,custody,ownerId:owner,jobId:job,receipt});if(observed.status!=="OBSERVED_ONLY")return blocked(observed.reason);
  if(observation!==null&&!observationMatches(observation,observed.evidence))return blocked("CLOSE_OBSERVATION_MISMATCH");
  const body={schema:"HELIX_EVIDENCE_JOURNAL_V1",ownerId:owner,jobId:job,evidence:observed.evidence,receipt,closeObservation:observation,classification:"LOCAL_UNATTESTED_INCIDENT_RECORD",terminationVerified:false,retryAuthorized:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};
  return {status:"VALID",record:{...body,recordSha256:hash(body)}};
 }
 function load(owner,job){const r=select.get(owner,job);if(!r)return null;if(Buffer.byteLength(r.payload)>MAX_BYTES)throw Error("CORRUPT_EVIDENCE");const x=JSON.parse(r.payload);const check=build(owner,job,x.receipt,x.closeObservation);if(check.status!=="VALID"||check.record.recordSha256!==r.digest||JSON.stringify(check.record)!==r.payload)throw Error("CORRUPT_OR_STALE_EVIDENCE");return check.record;}
 function record(owner,job,receipt,observation=null){
  if(!id(owner)||!id(job))return blocked("INVALID_ID");let tx=false;
  try{const raw=JSON.stringify({receipt,observation});if(Buffer.byteLength(raw)>MAX_BYTES)return blocked("EVIDENCE_SIZE_LIMIT");const x=JSON.parse(raw);db.exec("BEGIN IMMEDIATE");tx=true;
   const prior=load(owner,job),candidate=build(owner,job,x.receipt,x.observation);let result=candidate;
   if(candidate.status==="VALID"){
    const next=candidate.record,payload=JSON.stringify(next);
    if(prior)result=prior.recordSha256===next.recordSha256?{status:"DUPLICATE",record:prior}:blocked("IMMUTABLE_EVIDENCE_CONFLICT");
    else if(Buffer.byteLength(payload)>MAX_BYTES||count.get().n>=MAX_RECORDS)result=blocked("EVIDENCE_CAPACITY");
    else{insert.run(owner,job,next.recordSha256,payload);result={status:"RECORDED",record:next};}
   }
   db.exec("COMMIT");tx=false;return result;
  }catch{if(tx)try{db.exec("ROLLBACK");}catch{}return blocked("EVIDENCE_STORAGE_OR_INTEGRITY_ERROR");}
 }
 return Object.freeze({record,read:(owner,job)=>id(owner)&&id(job)?load(owner,job):null,close:()=>db.close()});
}
