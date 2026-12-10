import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runHelixSensitivity} from "./veto-helix-sensitivity.mjs";
const entry=fileURLToPath(import.meta.url),root=dirname(entry);
const MAX_INPUT=4*1024*1024,MAX_OUTPUT=8*1024*1024;
const digest=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const sha=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const keys=["operation","manifest","rows","expectedDatasetSha256","planInput","config","expectedPlanSha256"];
const valid=q=>!!q&&typeof q==="object"&&Object.keys(q).length===keys.length&&keys.every(k=>Object.hasOwn(q,k))&&q.operation==="SYNTHETIC_SENSITIVITY"&&q.manifest?.datasetKind==="SYNTHETIC"&&Array.isArray(q.rows)&&q.rows.length>0&&q.rows.length<=20000&&sha(q.expectedDatasetSha256)&&sha(q.expectedPlanSha256);
const fail=reason=>Object.freeze({status:"BLOCKED",reason,report:null,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false});
function execute(q){
 if(!valid(q))return fail("INVALID_REQUEST");
 const report=runHelixSensitivity(q.manifest,q.rows,q.expectedDatasetSha256,q.planInput,q.config,q.expectedPlanSha256);
 return report?{status:"COMPUTED",requestSha256:digest(q),report,reportSha256:digest(report)}:fail("EXPERIMENT_NOT_ADMITTED");
}
/** Local trusted-code subprocess; not an adversarial sandbox. Node permissions
 * limit filesystem/process access, NOT network or all OS capabilities. Heap cap
 * is not a total RSS quota. No credentials inherited, no arbitrary code or paths. */
export function runHelixResearchWorker(request,{timeoutMs=15000}={}){
 try{
  if(!valid(request)||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>15000)return fail("INVALID_REQUEST");
  const input=JSON.stringify(request);
  if(Buffer.byteLength(input)>MAX_INPUT)return fail("INPUT_LIMIT");
  const q=JSON.parse(input);if(!valid(q))return fail("INVALID_REQUEST");
  const allow=[entry,...["veto-helix-sensitivity.mjs","veto-helix-robustness.mjs","veto-helix-reference-backtest.mjs","veto-helix-dataset-admission.mjs","veto-helix-validation-plan.ts"].map(p=>join(root,p))];
  const p=spawnSync(process.execPath,["--experimental-strip-types","--experimental-permission",...allow.map(p=>"--allow-fs-read="+p),"--max-old-space-size=128",entry,"--worker"],{cwd:root,env:{},input,encoding:"utf8",timeout:timeoutMs,maxBuffer:MAX_OUTPUT,killSignal:"SIGKILL",shell:false,windowsHide:true});
  if(p.error)return fail(p.error.code==="ETIMEDOUT"?"TIMEOUT":p.error.code==="ENOBUFS"?"OUTPUT_LIMIT":"PROCESS_ERROR");
  if(p.status!==0)return fail("PROCESS_FAILED");
  const r=JSON.parse(p.stdout);
  if(r?.status==="BLOCKED")return fail(r.reason==="EXPERIMENT_NOT_ADMITTED"?r.reason:"INVALID_WORKER_RESULT");
  if(r?.status!=="COMPUTED"||r.requestSha256!==digest(q)||r.reportSha256!==digest(r.report)||r.report?.plan?.planSha256!==q.expectedPlanSha256||r.report?.plan?.datasetSha256!==q.expectedDatasetSha256||r.report?.classification!=="SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS"||r.report.holdoutEvaluated!==false||r.report.paperAuthorized!==false||r.report.liveAuthorized!==false)return fail("INVALID_WORKER_RESULT");
  return {status:"COMPUTED",requestSha256:r.requestSha256,reportSha256:r.reportSha256,report:r.report,executionBoundary:"LOCAL_TRUSTED_CODE_SUBPROCESS_NODE_PERMISSIONS",networkIsolationVerified:false,osSandboxVerified:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};
 }catch{return fail("INVALID_REQUEST_OR_RECEIPT");}
}
if(process.argv[1]&&resolve(process.argv[1])===entry&&process.argv[2]==="--worker"){
 try{
  const bytes=readFileSync(0);const r=bytes.length>MAX_INPUT?fail("INPUT_LIMIT"):execute(JSON.parse(bytes.toString("utf8")));
  const output=JSON.stringify(r);process.stdout.write(Buffer.byteLength(output)>MAX_OUTPUT?JSON.stringify(fail("OUTPUT_LIMIT")):output);
 }catch{process.stdout.write(JSON.stringify(fail("INVALID_REQUEST")));}
}
