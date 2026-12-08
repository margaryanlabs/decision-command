import {createHash} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const exact=(x,keys)=>!!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const MAX_EVENTS=24,MAX_BYTES=16*1024*1024,MAX_ATTEMPTS=3;
const fields={CREATE:["requestSha256","datasetSha256","planSha256"],CLAIM:["workerJobId","leaseId","leaseUntil"],CANCEL:[],FINISH:["leaseId","receipt"],EXPIRE:[],RETRY:[]};
function command(x){
 if(!x||!Object.hasOwn(fields,x.action)||!id(x.commandId)||!stamp(x.at)||!exact(x,["commandId","at","action",...fields[x.action]]))return null;
 const c={commandId:x.commandId,at:x.at,action:x.action};for(const k of fields[x.action])c[k]=x[k];
 return c;
}
function receiptOk(r,s){
 const keys=["schema","jobId","requestSha256","status","reason","report","reportSha256","networkIsolationVerified","osSandboxVerified","holdoutAccessGranted","paperAuthorized","liveAuthorized","receiptSha256"];
 if(!exact(r,keys)||r.schema!=="HELIX_RESEARCH_JOB_RECEIPT_V1"||r.jobId!==s.workerJobId||r.requestSha256!==s.requestSha256||!sha(r.receiptSha256)||!keys.slice(7,12).every(k=>r[k]===false))return false;
 const {receiptSha256,...body}=r;if(hash(body)!==receiptSha256)return false;
 if(["COMPLETED","INCOMPLETE"].includes(r.status))return r.reason===null&&r.report?.classification==="SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS"&&r.report.status===(r.status==="COMPLETED"?"COMPLETE":"INCOMPLETE")&&r.report.plan?.planSha256===s.planSha256&&r.report.plan?.datasetSha256===s.datasetSha256&&r.report.holdoutEvaluated===false&&r.report.validatedProfitability===false&&r.report.paperAuthorized===false&&r.report.liveAuthorized===false&&sha(r.reportSha256)&&hash(r.report)===r.reportSha256;
 return ["FAILED","CANCELLED","TIMED_OUT"].includes(r.status)&&typeof r.reason==="string"&&r.reason.length>0&&r.reason.length<=160&&r.report===null&&r.reportSha256===null;
}
function advance(s,c){
 if(!s){if(c.action!=="CREATE"||![c.requestSha256,c.datasetSha256,c.planSha256].every(sha))return null;return {requestSha256:c.requestSha256,datasetSha256:c.datasetSha256,planSha256:c.planSha256,status:"QUEUED",attempt:1,workerJobId:null,leaseId:null,leaseUntil:null,lastReceiptSha256:null,usedWorkerIds:[],usedLeaseIds:[]};}
 const next={...s};
 switch(c.action){
 case "CLAIM":if(s.status!=="QUEUED"||!id(c.workerJobId)||!id(c.leaseId)||s.usedWorkerIds.includes(c.workerJobId)||s.usedLeaseIds.includes(c.leaseId)||!stamp(c.leaseUntil)||c.leaseUntil<=c.at||c.leaseUntil-c.at>15000)return null;
 return {...next,status:"RUNNING",workerJobId:c.workerJobId,leaseId:c.leaseId,leaseUntil:c.leaseUntil,usedWorkerIds:[...s.usedWorkerIds,c.workerJobId],usedLeaseIds:[...s.usedLeaseIds,c.leaseId]};
 case "CANCEL":if(s.status==="QUEUED")return {...next,status:"CANCELLED"};if(s.status==="RUNNING"&&c.at<s.leaseUntil)return {...next,status:"STOPPING"};return null;
 case "FINISH":if(!["RUNNING","STOPPING"].includes(s.status)||c.leaseId!==s.leaseId||c.at>=s.leaseUntil||!receiptOk(c.receipt,s)||(s.status==="STOPPING"&&c.receipt.status!=="CANCELLED"))return null;
 return {...next,status:c.receipt.status,lastReceiptSha256:c.receipt.receiptSha256};
 case "EXPIRE":if(!["RUNNING","STOPPING"].includes(s.status)||c.at<s.leaseUntil)return null;return {...next,status:"ORPHANED"};
 case "RETRY":if(!["FAILED","TIMED_OUT"].includes(s.status)||!s.lastReceiptSha256||s.attempt>=MAX_ATTEMPTS)return null;
 return {...next,status:"QUEUED",attempt:s.attempt+1,workerJobId:null,leaseId:null,leaseUntil:null,lastReceiptSha256:null};
 default:return null;
 }
}
function replay(ownerId,jobId,events){
 if(!id(ownerId)||!id(jobId)||!Array.isArray(events)||events.length<1||events.length>MAX_EVENTS)return null;
 const identity={schema:"HELIX_RESEARCH_STATE_V1",ownerId,jobId},seen=new Set();let s=null,head=hash(identity),at=0;
 for(const [i,e] of events.entries()){
  const c=command(e?.command);if(!c||seen.has(c.commandId)||c.at<=at)return null;
  s=advance(s,c);if(!s)return null;
  const body={sequence:i+1,previousSha256:head,command:c};head=hash(body);
  if(JSON.stringify(e)!==JSON.stringify({...body,eventSha256:head}))return null;
  seen.add(c.commandId);at=c.at;
 }
 return freeze({...identity,version:events.length,headSha256:head,state:s,events,authenticationVerified:false,workerAttested:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false});
}
const blocked=reason=>({status:"BLOCKED",reason,record:null});
/** Local SQLite reference adapter only, not a production DB or RLS/auth boundary.
 * Owner, clock and receipts are supplied by a trusted caller. No worker dispatch.
 * Orphaned leases fail closed: no retry until a separate recovery protocol exists. */
export function openHelixResearchStateStore(path){
 const db=new DatabaseSync(path);db.exec("PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS research_jobs(owner TEXT NOT NULL,job TEXT NOT NULL,version INTEGER NOT NULL,head TEXT NOT NULL,events TEXT NOT NULL,PRIMARY KEY(owner,job)) STRICT");
 const select=db.prepare("SELECT version,head,events FROM research_jobs WHERE owner=? AND job=?"),insert=db.prepare("INSERT INTO research_jobs(owner,job,version,head,events) VALUES(?,?,?,?,?)"),update=db.prepare("UPDATE research_jobs SET version=?,head=?,events=? WHERE owner=? AND job=? AND version=? AND head=?");
 function load(owner,job){const row=select.get(owner,job);if(!row)return null;const r=replay(owner,job,JSON.parse(row.events));if(!r||r.version!==row.version||r.headSha256!==row.head)throw Error("CORRUPT_STATE");return r;}
 function apply(owner,job,expectedVersion,expectedHead,input){
  if(!id(owner)||!id(job)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||(expectedVersion===0?expectedHead!==null:!sha(expectedHead)))return blocked("INVALID_REQUEST");
  let c;try{const raw=JSON.stringify(input);if(!raw||Buffer.byteLength(raw)>MAX_BYTES)return blocked("INPUT_LIMIT");c=command(JSON.parse(raw));}catch{return blocked("INVALID_REQUEST");}if(!c)return blocked("INVALID_REQUEST");
  let tx=false;try{
   db.exec("BEGIN IMMEDIATE");tx=true;const prior=load(owner,job);
   const previous=prior?.events.find(e=>e.command.commandId===c.commandId);
   if(previous){db.exec("COMMIT");tx=false;return JSON.stringify(previous.command)===JSON.stringify(c)?{status:"DUPLICATE",record:prior}:blocked("COMMAND_ID_CONFLICT");}
   if((prior?.version??0)!==expectedVersion||(prior?.headSha256??null)!==expectedHead){db.exec("ROLLBACK");tx=false;return blocked("VERSION_CONFLICT");}
   const events=prior?[...prior.events]:[];const body={sequence:events.length+1,previousSha256:prior?.headSha256??hash({schema:"HELIX_RESEARCH_STATE_V1",ownerId:owner,jobId:job}),command:c};events.push({...body,eventSha256:hash(body)});
   const next=replay(owner,job,events);const raw=JSON.stringify(events);
   if(!next||Buffer.byteLength(raw)>MAX_BYTES){db.exec("ROLLBACK");tx=false;return blocked("TRANSITION_NOT_ADMITTED");}
   if(prior){const r=update.run(next.version,next.headSha256,raw,owner,job,expectedVersion,expectedHead);if(r.changes!==1)throw Error("VERSION_CONFLICT");}else insert.run(owner,job,next.version,next.headSha256,raw);
   db.exec("COMMIT");tx=false;return {status:"RECORDED",record:next};
  }catch{if(tx)try{db.exec("ROLLBACK");}catch{}return blocked("STORAGE_OR_INTEGRITY_ERROR");}
 }
 return Object.freeze({apply,read:(owner,job)=>{if(!id(owner)||!id(job))return null;return load(owner,job);},close:()=>db.close()});
}
