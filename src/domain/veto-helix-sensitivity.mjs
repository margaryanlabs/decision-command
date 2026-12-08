import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
import {runHelixRobustness} from "./veto-helix-robustness.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const bounded=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
const axis=(xs,max)=>Array.isArray(xs)&&xs.length>=2&&xs.length<=4&&Array.from(xs).every((x,i)=>Number.isSafeInteger(x)&&x>=1&&x<=max&&(i===0||x>xs[i-1]));
const keys=["feeBps","slippageBps","fundingStressBpsPerBar"];
/** Predeclare a complete Cartesian grid, not an independently timestamped model freeze. */
export function planHelixSensitivity(manifest,rows,expectedSha256,planInput,config){
 if(manifest?.datasetKind!=="SYNTHETIC"||!config)return null;
 const {lookbacks,holdings,initialUsd,exposurePct,scenarios}=config;
 if(!axis(lookbacks,200)||!axis(holdings,100)||!bounded(initialUsd,100,1e9)||!bounded(exposurePct,1,25)||!Array.isArray(scenarios)||scenarios.length<2||scenarios.length>4)return null;
 const costs=[];
 for(const s of scenarios){
  if(!s||!keys.every(k=>bounded(s[k],0,100)))return null;
  const c=Object.fromEntries(keys.map(k=>[k,s[k]])),prev=costs.at(-1);
  if(prev&&(keys.some(k=>c[k]<prev[k])||keys.every(k=>c[k]===prev[k])))return null;
  costs.push(c);
 }
 const a=admitHelixExperiment(manifest,rows,expectedSha256,planInput);
 if(!a||holdings.at(-1)+1>a.plan.horizonBars)return null;
 const foldCount=a.plan.folds.length,barCount=(a.plan.folds[0].developmentTest.end-a.plan.folds[0].developmentTest.start)/a.plan.intervalMs;
 const perCandidate=foldCount*costs.length,candidateCount=lookbacks.length*holdings.length,expectedRuns=perCandidate*candidateCount;
 if(perCandidate>48||barCount>2000||expectedRuns>96||expectedRuns*barCount*barCount>8_000_000||expectedRuns*rows.length>500_000)return null;
 const policy={lookbacks:[...lookbacks],holdings:[...holdings],initialUsd,exposurePct,scenarios:costs};
 const candidates=lookbacks.flatMap(lookbackBars=>holdings.map(holdingBars=>({lookbackBars,holdingBars})));
 const body={schema:"HELIX_SENSITIVITY_PLAN_V1",experimentIdentity:a.identity,datasetSha256:a.sha256,policy,candidates,foldCount,expectedRuns,independentFreeze:false};
 return freeze({...body,planSha256:hash(body)});
}
/** Complete declared grid; no adaptive search, ranking, selection or holdout. */
export function runHelixSensitivity(manifest,rows,expectedSha256,planInput,config,expectedPlanSha256){
 const plan=planHelixSensitivity(manifest,rows,expectedSha256,planInput,config);
 if(!plan||plan.planSha256!==expectedPlanSha256)return null;
 const {initialUsd,exposurePct,scenarios}=plan.policy;
 const candidates=plan.candidates.map((c,index)=>{
  const r=runHelixRobustness(manifest,rows,expectedSha256,planInput,{...c,initialUsd,exposurePct,scenarios});
  return {candidateIndex:index+1,...c,status:r?.status??"UNAVAILABLE",computedRuns:r?.computedRuns??0,report:r??null,reportSha256:r?hash(r):null};
 });
 const complete=candidates.every(c=>c.status==="COMPLETE");
 const surfaces=scenarios.map((costs,i)=>{
  const cells=candidates.map(c=>({candidateIndex:c.candidateIndex,lookbackBars:c.lookbackBars,holdingBars:c.holdingBars,summary:c.report?.scenarios[i]?.summary??null}));
  const summaries=cells.map(c=>c.summary);
  const available=summaries.every(s=>s!==null);
  return {scenarioIndex:i+1,costs,cells,status:available?"COMPLETE":"INCOMPLETE",descriptors:available?{candidateCount:cells.length,positiveMeanCandidates:summaries.filter(s=>s.meanReturnPct>0).length,negativeMeanCandidates:summaries.filter(s=>s.meanReturnPct<0).length,flatMeanCandidates:summaries.filter(s=>s.meanReturnPct===0).length,meanReturnRangePercentagePoints:Math.max(...summaries.map(s=>s.meanReturnPct))-Math.min(...summaries.map(s=>s.meanReturnPct)),allFoldsPositiveCandidates:summaries.filter(s=>s.positiveFolds===plan.foldCount).length}:null};
 });
 const body={schema:"HELIX_PARAMETER_SENSITIVITY_V1",classification:"SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS",plan,status:complete?"COMPLETE":"INCOMPLETE",expectedRuns:plan.expectedRuns,computedRuns:candidates.reduce((n,c)=>n+c.computedRuns,0),candidates,surfaces,selectedStrategy:null,multipleTestingAdjustedSignificance:null,overfittingEstablished:null,holdoutEvaluated:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false};
 return freeze({...body,reportSha256:hash(body)});
}
