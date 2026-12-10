import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
import {planHelixSensitivity,runHelixSensitivity} from "./veto-helix-sensitivity.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==="string"&&x.length>0&&x.length<=1200&&x===x.trim();
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const stamp=x=>Number.isSafeInteger(x)&&x>0;
/** Rebuild a bounded, declared synthetic family from inputs, not supplied reports.
 * This is a local audit chain, not authenticated storage or proof of all external trials. */
export function buildHelixExperimentRegistry(manifest,rows,expectedSha256,planInput,family,attempts){
 if(!family||!id(family.familyId)||!sha(family.declaredImplementationSha)||!Array.isArray(attempts)||attempts.length<1||attempts.length>8)return null;
 const a=admitHelixExperiment(manifest,rows,expectedSha256,planInput);
 if(!a||a.manifest.datasetKind!=="SYNTHETIC")return null;
 const identity={schema:"HELIX_EXPERIMENT_FAMILY_V1",familyId:family.familyId,declaredImplementationSha:family.declaredImplementationSha,experimentIdentity:a.identity,datasetSha256:a.sha256,strategy:"FIXED_PAST_CLOSE_MOMENTUM_LONG_CASH_V1"};
 const familySha256=hash(identity),ids=new Set(),hypotheses=new Map(),prepared=[];
 let previousAt=0,declaredRuns=0;
 // Validate every declaration and total budget before executing any reference run.
 for(const t of attempts){
  if(!t||!id(t.attemptId)||ids.has(t.attemptId)||!id(t.hypothesisId)||!text(t.hypothesis)||!stamp(t.declaredAt)||t.declaredAt<a.plan.asOf||t.declaredAt<=previousAt||!["RUN","CANCEL_BEFORE_RUN"].includes(t.action))return null;
  if(t.action==="RUN"?t.cancelReason!==null:!["USER_CANCELLED","RESOURCE_LIMIT"].includes(t.cancelReason))return null;
  if(hypotheses.has(t.hypothesisId)&&hypotheses.get(t.hypothesisId)!==t.hypothesis)return null;
  const p=planHelixSensitivity(manifest,rows,expectedSha256,planInput,t.config);
  if(!p||p.planSha256!==t.planSha256)return null;
  declaredRuns+=p.expectedRuns;
  ids.add(t.attemptId);hypotheses.set(t.hypothesisId,t.hypothesis);previousAt=t.declaredAt;
  prepared.push({attemptId:t.attemptId,hypothesisId:t.hypothesisId,hypothesis:t.hypothesis,declaredAt:t.declaredAt,action:t.action,cancelReason:t.cancelReason,plan:p});
 }
 const bars=(a.plan.folds[0].developmentTest.end-a.plan.folds[0].developmentTest.start)/a.plan.intervalMs;
 if(declaredRuns>192||declaredRuns*bars*bars>8_000_000||declaredRuns*rows.length>500_000)return null;
 const declaredPolicies=new Set(),submittedPolicies=new Set(),priorPlans=new Map(),records=[];
 let head=familySha256,submittedRuns=0,computedRuns=0,negativeMeanSummaries=0,unknownMeanSummaries=0;
 for(const t of prepared){
  const p=t.plan,policy=p.policy;
  // Count distinct candidate-cost policies within this one dataset/schedule/code family.
  for(const c of p.candidates)for(const costs of policy.scenarios){
   const key=hash([c,policy.initialUsd,policy.exposurePct,costs]);declaredPolicies.add(key);if(t.action==="RUN")submittedPolicies.add(key);
  }
  const repeat=priorPlans.get(p.planSha256)??0;priorPlans.set(p.planSha256,repeat+1);
  const report=t.action==="RUN"?runHelixSensitivity(manifest,rows,expectedSha256,planInput,policy,p.planSha256):null;
  if(t.action==="RUN"){
   submittedRuns+=p.expectedRuns;computedRuns+=report?.computedRuns??0;
   for(let i=0;i<p.candidates.length;i++)for(let j=0;j<policy.scenarios.length;j++){
    const summary=report?.candidates[i]?.report?.scenarios[j]?.summary??null;
    if(summary===null)unknownMeanSummaries++;else if(summary.meanReturnPct<0)negativeMeanSummaries++;
   }
  }
  const body={sequence:records.length+1,previousSha256:head,...t,priorMatchingPlanAttempts:repeat,status:t.action==="CANCEL_BEFORE_RUN"?"DECLARED_CANCELLED":report?.status??"UNAVAILABLE",computedRuns:report?.computedRuns??0,report,reportSha256:report?.reportSha256??null};
  head=hash(body);records.push({...body,recordSha256:head});
 }
 const body={...identity,familySha256,headSha256:head,records,accounting:{declaredAttempts:records.length,declaredHypotheses:hypotheses.size,declaredDistinctPlans:priorPlans.size,repeatedPlanAttempts:records.filter(r=>r.priorMatchingPlanAttempts>0).length,declaredDistinctCandidateCostPolicies:declaredPolicies.size,submittedDistinctCandidateCostPolicies:submittedPolicies.size,declaredReferenceRuns:declaredRuns,submittedReferenceRuns:submittedRuns,computedReferenceRuns:computedRuns,uncomputedSubmittedRuns:submittedRuns-computedRuns,declaredCancelledAttempts:records.filter(r=>r.status==="DECLARED_CANCELLED").length,negativeMeanSummaryOccurrences:negativeMeanSummaries,unknownMeanSummaryOccurrences:unknownMeanSummaries},classification:"SYNTHETIC_DECLARED_FAMILY_ACCOUNTING",externalTrialCoverageVerified:false,independentPreregistration:false,implementationAttested:false,multipleTestingAdjustedSignificance:null,selectedStrategy:null,holdoutEvaluated:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false};
 return freeze({...body,registrySha256:hash(body)});
}
/** Rebuild from separately supplied original declarations and expected registry digest. */
export function replayHelixExperimentRegistry(registry,manifest,rows,expectedSha256,planInput,family,attempts,expectedRegistrySha256){
 try{const r=buildHelixExperimentRegistry(manifest,rows,expectedSha256,planInput,family,attempts);return !!r&&r.registrySha256===expectedRegistrySha256&&JSON.stringify(r)===JSON.stringify(registry);}catch{return false;}
}
