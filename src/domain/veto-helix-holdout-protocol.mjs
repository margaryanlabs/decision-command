import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
import {buildHelixExperimentRegistry} from "./veto-helix-experiment-registry.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const bounded=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
const positive=x=>Number.isSafeInteger(x)&&x>0;
const digest=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
/** A consistency commitment only. No holdout evaluator, data export or permission token.
 * The caller already owns the input rows; independence cannot be established here. */
export function prepareHelixHoldout(manifest,rows,expectedSha256,planInput,family,attempts,expectedRegistrySha256,request){
 try{
  if(!request||!digest(expectedRegistrySha256)||typeof request.attemptId!=="string"||!positive(request.candidateIndex)||!positive(request.scenarioIndex)||!positive(request.declaredFreezeAt))return null;
  const k=request.criteria;
  if(!k||!bounded(k.minNetReturnPct,0,100)||!bounded(k.minExcessReturnPct,0,100)||!bounded(k.maxOpenMarkDrawdownPct,0,100)||!positive(k.minTrades)||k.minTrades>2000)return null;
  const a=admitHelixExperiment(manifest,rows,expectedSha256,planInput);
  if(!a||a.manifest.datasetKind!=="SYNTHETIC")return null;
  const registry=buildHelixExperimentRegistry(manifest,rows,expectedSha256,planInput,family,attempts);
  if(!registry||registry.registrySha256!==expectedRegistrySha256||registry.accounting.uncomputedSubmittedRuns!==0||request.declaredFreezeAt<=registry.records.at(-1).declaredAt)return null;
  const record=registry.records.find(r=>r.attemptId===request.attemptId);
  if(!record||record.action!=="RUN"||record.status!=="COMPLETE")return null;
  const candidate=record.report.candidates[request.candidateIndex-1];
  const scenario=candidate?.report?.scenarios[request.scenarioIndex-1];
  if(!candidate||candidate.status!=="COMPLETE"||!scenario?.summary)return null;
  const {reservedHoldout:window,intervalMs:step,horizonBars,embargoBars}=a.plan;
  const policy={lookbackBars:candidate.lookbackBars,holdingBars:candidate.holdingBars,initialUsd:record.plan.policy.initialUsd,exposurePct:record.plan.policy.exposurePct,...scenario.costs};
  // Count feasible decision opportunities under the existing reference schedule only.
  const slots=Math.max(0,Math.floor((window.decisionCount-1-(policy.lookbackBars+1))/(policy.holdingBars+2))+1);
  if(!slots||k.minTrades>slots||(window.end-window.start)/step>2000)return null;
  const body={schema:"HELIX_HOLDOUT_COMMITMENT_V1",classification:"SYNTHETIC_PREPARATION_ONLY",familySha256:registry.familySha256,registrySha256:registry.registrySha256,registryHeadSha256:registry.headSha256,datasetSha256:a.sha256,experimentIdentity:a.identity,declaredImplementationSha:registry.declaredImplementationSha,strategy:registry.strategy,selection:{attemptId:record.attemptId,recordSha256:record.recordSha256,candidateIndex:request.candidateIndex,candidateReportSha256:candidate.reportSha256,scenarioIndex:request.scenarioIndex},policy,window,intervalMs:step,horizonBars,embargoBars,maximumDecisionOpportunities:slots,criteria:{minNetReturnPct:k.minNetReturnPct,minExcessReturnPct:k.minExcessReturnPct,maxOpenMarkDrawdownPct:k.maxOpenMarkDrawdownPct,minTrades:k.minTrades},declaredFreezeAt:request.declaredFreezeAt,status:"BLOCKED",blockers:["DATA_SOURCE_RIGHTS_AND_CLOCKS_UNATTESTED","NO_INDEPENDENT_PREREGISTRATION_OR_TRUSTED_FREEZE","NO_VERIFIED_RUNTIME_IMPLEMENTATION","NO_SEALED_HOLDOUT_CUSTODY","NO_ATOMIC_SINGLE_USE_EVALUATION_BOUNDARY"],holdoutAccessGranted:false,holdoutEvaluated:false,modelFrozen:false,independentFreeze:false,externalTrialCoverageVerified:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false};
  return freeze({...body,commitmentSha256:hash(body)});
 }catch{return null;}
}
/** Compare a separately expected commitment and original declarations, not just self-hashes. */
export function replayHelixHoldoutCommitment(commitment,manifest,rows,expectedSha256,planInput,family,attempts,expectedRegistrySha256,request,expectedCommitmentSha256){
 try{if(!digest(expectedCommitmentSha256))return false;const r=prepareHelixHoldout(manifest,rows,expectedSha256,planInput,family,attempts,expectedRegistrySha256,request);return !!r&&r.commitmentSha256===expectedCommitmentSha256&&JSON.stringify(r)===JSON.stringify(commitment);}catch{return false;}
}
