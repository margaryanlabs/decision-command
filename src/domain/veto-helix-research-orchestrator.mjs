import {createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {performance} from "node:perf_hooks";
const root=dirname(fileURLToPath(import.meta.url)),entry=join(root,"veto-helix-research-worker.mjs");
const MAX_INPUT=4*1024*1024,MAX_OUTPUT=8*1024*1024,MAX_JOBS=8;
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const keys=["operation","manifest","rows","expectedDatasetSha256","planInput","config","expectedPlanSha256"];
const valid=q=>!!q&&typeof q==="object"&&Object.keys(q).length===keys.length&&keys.every(k=>Object.hasOwn(q,k))&&q.operation==="SYNTHETIC_SENSITIVITY"&&q.manifest?.datasetKind==="SYNTHETIC"&&Array.isArray(q.rows)&&q.rows.length>0&&q.rows.length<=20000&&sha(q.expectedDatasetSha256)&&sha(q.expectedPlanSha256);
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const reject=reason=>Object.freeze({accepted:false,reason});
/** Bounded in-memory supervisor for trusted synthetic research. No persistence,
 * authentication, restart recovery, OS/network sandbox, or final holdout custody.
 * Deadline includes queue time. A running slot is released only after child close.
 * No automatic retry; rejected submissions do not consume a journal slot. */
export function createHelixResearchOrchestrator({concurrency=1}={}){
 if(!Number.isSafeInteger(concurrency)||concurrency<1||concurrency>2)throw Error("INVALID_CONCURRENCY");
 const jobs=new Map(),queue=[];let active=0;
 const args=["--experimental-strip-types","--experimental-permission",...[entry,...["veto-helix-sensitivity.mjs","veto-helix-robustness.mjs","veto-helix-reference-backtest.mjs","veto-helix-dataset-admission.mjs","veto-helix-validation-plan.ts"].map(p=>join(root,p))].map(p=>"--allow-fs-read="+p),"--max-old-space-size=128",entry,"--worker"];
 function settle(j,status,reason,report=null){
  if(j.receipt)return;
  clearTimeout(j.timer);j.state=status;j.input=null;j.child=null;
  const body={schema:"HELIX_RESEARCH_JOB_RECEIPT_V1",jobId:j.id,requestSha256:j.requestSha256,status,reason,report,reportSha256:report?hash(report):null,networkIsolationVerified:false,osSandboxVerified:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};
  j.receipt=freeze({...body,receiptSha256:hash(body)});
  if(j.closeEvent){const observation={schema:"HELIX_LOCAL_CHILD_CLOSE_V1",jobId:j.id,requestSha256:j.requestSha256,receiptSha256:j.receipt.receiptSha256,...j.closeEvent,classification:"LOCAL_SUPERVISOR_OBSERVATION",independentTerminationVerified:false};j.observation=freeze({...observation,observationSha256:hash(observation)});}
  j.resolve(j.receipt);
 }
 function stop(j,status,reason){
  if(j.receipt||j.stop)return false;
  if(j.state==="QUEUED"){
   const i=queue.indexOf(j);if(i>=0)queue.splice(i,1);
   settle(j,status,reason);pump();return true;
  }
  j.stop={status,reason};j.state="STOPPING";
  // The first terminal intent wins; do not release capacity before close.
  j.child?.kill("SIGKILL");return true;
 }
 function start(j){
  if(performance.now()>=j.deadline){settle(j,"TIMED_OUT","DEADLINE_EXCEEDED");return;}
  j.state="RUNNING";active++;
  let p;
  try{p=spawn(process.execPath,args,{cwd:root,env:{},stdio:["pipe","pipe","pipe"],shell:false,windowsHide:true});}
  catch{active--;settle(j,"FAILED","PROCESS_START_FAILED");return;}
  j.child=p;let bytes=0,stderrBytes=0,spawnObserved=false;const stdout=[];
  p.once("spawn",()=>{spawnObserved=true;});
  p.stdout.on("data",b=>{
   if(j.stop)return;bytes+=b.length;
   if(bytes+stderrBytes>MAX_OUTPUT){stop(j,"FAILED","OUTPUT_LIMIT");return;}stdout.push(b);
  });
  p.stderr.on("data",b=>{if(j.stop)return;stderrBytes+=b.length;if(bytes+stderrBytes>MAX_OUTPUT)stop(j,"FAILED","OUTPUT_LIMIT");});
  p.stdin.on("error",()=>{if(!j.stop)stop(j,"FAILED","INPUT_PIPE_ERROR");});
  p.on("error",()=>{if(!j.stop)stop(j,"FAILED","PROCESS_ERROR");});
  p.once("close",(code,signal)=>{
   if(spawnObserved&&((Number.isSafeInteger(code)&&code>=0&&signal===null)||(code===null&&typeof signal==="string"&&/^SIG[A-Z0-9]+$/.test(signal))))j.closeEvent={exitCode:code,signal};
   active--;
   if(j.stop)settle(j,j.stop.status,j.stop.reason);
   else if(performance.now()>=j.deadline)settle(j,"TIMED_OUT","DEADLINE_EXCEEDED");
   else if(code!==0)settle(j,"FAILED","PROCESS_FAILED");
   else try{
    const r=JSON.parse(Buffer.concat(stdout).toString("utf8"));
    if(r?.status==="BLOCKED")settle(j,"FAILED",r.reason==="EXPERIMENT_NOT_ADMITTED"?r.reason:"WORKER_BLOCKED");
    else if(r?.status!=="COMPUTED"||r.requestSha256!==j.requestSha256||r.reportSha256!==hash(r.report)||r.report?.plan?.planSha256!==j.planSha256||r.report?.plan?.datasetSha256!==j.datasetSha256||r.report?.classification!=="SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS"||!["COMPLETE","INCOMPLETE"].includes(r.report.status)||r.report.holdoutEvaluated!==false||r.report.validatedProfitability!==false||r.report.paperAuthorized!==false||r.report.liveAuthorized!==false)settle(j,"FAILED","INVALID_WORKER_RESULT");
    else settle(j,r.report.status==="COMPLETE"?"COMPLETED":"INCOMPLETE",null,r.report);
   }catch{settle(j,"FAILED","INVALID_WORKER_RESULT");}
   pump();
  });
  p.stdin.end(j.input);j.input=null;
 }
 function pump(){while(active<concurrency&&queue.length)start(queue.shift());}
 function submit(jobId,request,{timeoutMs=15000}={}){
  try{
   if(!id(jobId)||!valid(request)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)return reject("INVALID_REQUEST");
   if(jobs.has(jobId))return reject("DUPLICATE_JOB_ID");
   if(jobs.size>=MAX_JOBS)return reject("JOURNAL_CAPACITY");
   const input=JSON.stringify(request);if(Buffer.byteLength(input)>MAX_INPUT)return reject("INPUT_LIMIT");
   const q=JSON.parse(input);if(!valid(q))return reject("INVALID_REQUEST");
   let resolve;const result=new Promise(r=>{resolve=r;});
   const j={id:jobId,input,requestSha256:hash(q),planSha256:q.expectedPlanSha256,datasetSha256:q.expectedDatasetSha256,deadline:performance.now()+timeoutMs,state:"QUEUED",stop:null,receipt:null,child:null,resolve,timer:null};
   jobs.set(jobId,j);queue.push(j);j.timer=setTimeout(()=>stop(j,"TIMED_OUT","DEADLINE_EXCEEDED"),timeoutMs);pump();
   return Object.freeze({accepted:true,jobId,requestSha256:j.requestSha256,result});
  }catch{return reject("INVALID_REQUEST");}
 }
 return Object.freeze({submit,cancel:jobId=>{const j=jobs.get(jobId);return !!j&&stop(j,"CANCELLED","USER_CANCELLED");},snapshot:()=>freeze({active,queued:queue.length,capacity:MAX_JOBS,jobs:[...jobs.values()].map(j=>({jobId:j.id,requestSha256:j.requestSha256,status:j.state,receiptSha256:j.receipt?.receiptSha256??null}))}),receipt:jobId=>jobs.get(jobId)?.receipt??null,closeObservation:jobId=>jobs.get(jobId)?.observation??null});
}
