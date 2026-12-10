import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
import {runHelixRobustness} from "./veto-helix-robustness.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const text=(x,max)=>typeof x==="string"&&x.length>0&&x.length<=max&&x===x.trim();
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const planKeys=["datasetStart","datasetEnd","asOf","intervalMs","trainBars","validationBars","testBars","holdoutBars","horizonBars","embargoBars","strideBars"];
/** Replayable synthetic research document, not trusted persistence, a signature,
 * an independently frozen model, a strategy approval or a final holdout report. */
export function createHelixResearchPassport(manifest,rows,expectedSha256,planInput,config,descriptor){
 if(!descriptor||!text(descriptor.researchId,128)||!Number.isSafeInteger(descriptor.revision)||descriptor.revision<1||!text(descriptor.hypothesis,1200)||!sha(descriptor.declaredImplementationSha)||!stamp(descriptor.createdAt))return null;
 const admitted=admitHelixExperiment(manifest,rows,expectedSha256,planInput);
 if(!admitted||descriptor.createdAt<admitted.plan.asOf)return null;
 const report=runHelixRobustness(manifest,rows,expectedSha256,planInput,config);
 if(!report||report.experimentIdentity!==admitted.identity||report.datasetSha256!==admitted.sha256)return null;
 const body={schema:"HELIX_RESEARCH_PASSPORT_V1",classification:"SYNTHETIC_DEVELOPMENT_RESEARCH",descriptor:{researchId:descriptor.researchId,revision:descriptor.revision,hypothesis:descriptor.hypothesis,declaredImplementationSha:descriptor.declaredImplementationSha,createdAt:descriptor.createdAt},strategy:"FIXED_PAST_CLOSE_MOMENTUM_LONG_CASH_V1",dataset:{manifest:admitted.manifest,sha256:admitted.sha256},planInput:Object.fromEntries(planKeys.map(k=>[k,planInput[k]])),policy:report.policy,report,reportSha256:hash(report),status:report.status,holdoutEvaluated:false,implementationAttested:false,sourceAttested:false,rightsVerified:false,datasetVerified:false,modelFrozen:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false};
 return freeze({...body,passportSha256:hash(body)});
}
/** Recompute using independently supplied expected data digest and declared code
 * reference. Exact canonical JSON comparison rejects changed results/fields.
 * This is numerical replay, NOT proof of who generated the document or ran the code. */
export function replayHelixResearchPassport(passport,manifest,rows,expectedSha256,expectedImplementationSha){
 try{
  if(!passport||!sha(expectedImplementationSha)||passport.descriptor?.declaredImplementationSha!==expectedImplementationSha)return false;
  const replay=createHelixResearchPassport(manifest,rows,expectedSha256,passport.planInput,passport.policy,passport.descriptor);
  return replay!==null&&JSON.stringify(replay)===JSON.stringify(passport);
 }catch{return false;}
}
