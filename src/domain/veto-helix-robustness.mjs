import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
import {runHelixReferenceBacktest} from "./veto-helix-reference-backtest.mjs";
const keys=["feeBps","slippageBps","fundingStressBpsPerBar"];
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const bounded=(x,min,max)=>finite(x)&&x>=min&&x<=max;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
function summary(rows){
 if(rows.some(r=>r.status!=="COMPUTED"))return null;
 const returns=rows.map(r=>r.strategy.returnPct).sort((a,b)=>a-b),n=returns.length;
 const median=returns[Math.floor((n-1)/2)]/2+returns[Math.floor(n/2)]/2;
 return {foldCount:n,meanReturnPct:returns.reduce((s,x)=>s+x/n,0),medianReturnPct:median,worstReturnPct:returns[0],bestReturnPct:returns.at(-1),positiveFolds:returns.filter(x=>x>0).length,negativeFolds:returns.filter(x=>x<0).length,flatFolds:returns.filter(x=>x===0).length,noTradeFolds:rows.filter(r=>r.strategy.tradeCount===0).length,worstOpenMarkDrawdownPct:Math.max(...rows.map(r=>r.strategy.maxDrawdownPct)),meanExcessReturnPct:rows.reduce((s,r)=>s+r.excessReturnPct/n,0),benchmarkOutperformedFolds:rows.filter(r=>r.excessReturnPct>0).length};
}
/** Synthetic development diagnostics; no fit, selection, holdout or capital compounding. */
export function runHelixRobustness(manifest,rows,expectedSha256,planInput,config){
 if(manifest?.datasetKind!=="SYNTHETIC"||!config)return null;
 const {lookbackBars,holdingBars,initialUsd,exposurePct,scenarios}=config;
 if(!integer(lookbackBars,1,200)||!integer(holdingBars,1,100)||!bounded(initialUsd,100,1e9)||!bounded(exposurePct,1,25)||!Array.isArray(scenarios)||scenarios.length<2||scenarios.length>4)return null;
 const costs=[];
 for(let i=0;i<scenarios.length;i++){
  const s=scenarios[i];
  if(!s||!keys.every(k=>bounded(s[k],0,100)))return null;
  const c=Object.fromEntries(keys.map(k=>[k,s[k]]));
  const prev=costs.at(-1);
  if(prev&&(keys.some(k=>c[k]<prev[k])||keys.every(k=>c[k]===prev[k])))return null;
  costs.push(c);
 }
 const admitted=admitHelixExperiment(manifest,rows,expectedSha256,planInput);
 if(!admitted||holdingBars+1>admitted.plan.horizonBars)return null;
 const folds=admitted.plan.folds,step=admitted.plan.intervalMs,barCount=(folds[0].developmentTest.end-folds[0].developmentTest.start)/step;
 const runCount=folds.length*costs.length;
 if(runCount>48||barCount>2000||runCount*barCount*barCount>8_000_000||runCount*rows.length>500_000)return null;
 const policy={lookbackBars,holdingBars,initialUsd,exposurePct,scenarios:costs};
 const report=costs.map((c,i)=>{
  const cells=folds.map(f=>{
   const r=runHelixReferenceBacktest(manifest,rows,expectedSha256,planInput,{foldIndex:f.index,lookbackBars,holdingBars,initialUsd,exposurePct,...c});
   const base={foldIndex:f.index,window:f.developmentTest};
   if(!r)return {...base,status:"UNAVAILABLE",reason:"REFERENCE_RUN_NOT_ADMITTED"};
   const compact=x=>({returnPct:x.returnPct,tradeCount:x.tradeCount,maxDrawdownPct:x.maxDrawdownPct,costs:x.costs});
   return {...base,status:"COMPUTED",referenceIdentity:r.identity,resultSha256:hash(r),decisionCount:r.decisionCount,strategy:compact(r.strategy),benchmark:compact(r.benchmark),excessReturnPct:r.excessReturnPct};
  });
  return {scenarioIndex:i+1,costs:c,cells,summary:summary(cells)};
 });
 const complete=report.every(s=>s.summary!==null);
 const comparisons=report.slice(1).map(s=>{
  const pairs=s.cells.map((r,i)=>{const base=report[0].cells[i];return {foldIndex:r.foldIndex,returnDeltaPct:r.status==="COMPUTED"&&base.status==="COMPUTED"?r.strategy.returnPct-base.strategy.returnPct:null};});
  return {scenarioIndex:s.scenarioIndex,pairs,meanReturnDeltaPct:pairs.every(p=>p.returnDeltaPct!==null)?pairs.reduce((sum,p)=>sum+p.returnDeltaPct/pairs.length,0):null};
 });
 return freeze({schema:"HELIX_ROBUSTNESS_V1",classification:"SYNTHETIC_DEVELOPMENT_DIAGNOSTICS",identity:hash(["HELIX_ROBUSTNESS_V1",admitted.identity,policy]),datasetSha256:admitted.sha256,experimentIdentity:admitted.identity,policy,status:complete?"COMPLETE":"INCOMPLETE",expectedRuns:runCount,computedRuns:report.reduce((n,s)=>n+s.cells.filter(r=>r.status==="COMPUTED").length,0),aggregation:"EQUAL_WEIGHT_INDEPENDENT_FOLD_SUMMARIES_NOT_COMPOUNDED",scenarios:report,comparisons,selectedStrategy:null,portfolioReturnPct:null,holdoutEvaluated:false,statisticalSignificance:null,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false});
}
