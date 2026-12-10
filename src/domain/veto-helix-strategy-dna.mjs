import {createHash} from "node:crypto";
import {replayHelixResearchPassport} from "./veto-helix-research-passport.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const freeze=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const safe=x=>finite(x)?x:null;
const mean=xs=>xs.length?safe(xs.reduce((s,x)=>s+x/xs.length,0)):null;
function populationDispersion(xs){
 const scale=Math.max(...xs.map(Math.abs));
 if(scale===0)return 0;
 const normalized=xs.map(x=>x/scale),center=mean(normalized);
 return safe(scale*Math.sqrt(mean(normalized.map(x=>(x-center)**2))));
}
function scenarioProfile(s,initialUsd){
 const computed=s.cells.filter(c=>c.status==="COMPUTED"),n=s.cells.length;
 const coverage={expectedFolds:n,computedFolds:computed.length,unavailableFolds:n-computed.length};
 const base={scenarioIndex:s.scenarioIndex,costPolicy:{...s.costs},coverage};
 if(computed.length!==n||!n||!s.summary)return {...base,status:"INCOMPLETE",metrics:null};
 const returns=computed.map(c=>c.strategy.returnPct),opportunities=computed.reduce((a,c)=>a+c.decisionCount,0),trades=computed.reduce((a,c)=>a+c.strategy.tradeCount,0);
 // Normalize each independent fold by its own reset starting capital; never sum into portfolio P&L.
 const cost=(key)=>{const xs=computed.map(c=>safe(c.strategy.costs[key]/initialUsd*100));return xs.every(x=>x!==null)?mean(xs):null;};
 return {...base,status:"COMPLETE",metrics:{meanFoldReturnPct:s.summary.meanReturnPct,medianFoldReturnPct:s.summary.medianReturnPct,worstFoldReturnPct:s.summary.worstReturnPct,bestFoldReturnPct:s.summary.bestReturnPct,foldReturnPopulationDispersionPct:populationDispersion(returns),positiveFoldFraction:s.summary.positiveFolds/n,negativeFoldFraction:s.summary.negativeFolds/n,flatFoldFraction:s.summary.flatFolds/n,noTradeFoldFraction:s.summary.noTradeFolds/n,meanExcessReturnPct:s.summary.meanExcessReturnPct,benchmarkOutperformanceFoldFraction:s.summary.benchmarkOutperformedFolds/n,worstOpenMarkDrawdownPct:s.summary.worstOpenMarkDrawdownPct,decisionOpportunities:opportunities,tradeCount:trades,tradeOpportunityFraction:opportunities?trades/opportunities:null,meanFeesPctOfStartingCapital:cost("feesUsd"),meanSlippagePctOfStartingCapital:cost("slippageUsd"),meanAssumedFundingDebitPctOfStartingCapital:cost("modeledFundingDebitUsd")}};
}
/** Numerical research descriptors from a replayed synthetic passport. The expected
 * code reference is declared, not a runtime attestation. No scores or trading authority. */
export function deriveHelixStrategyDna(passport,manifest,rows,expectedSha256,expectedImplementationSha){
 try{
  if(!replayHelixResearchPassport(passport,manifest,rows,expectedSha256,expectedImplementationSha))return null;
  const {report,policy}=passport;
  const profiles=report.scenarios.map(s=>scenarioProfile(s,policy.initialUsd));
  const stress=report.scenarios.slice(1).map((s,i)=>{
   const baseline=report.scenarios[0],comparison=report.comparisons[i];
   const pairs=s.cells.map((c,j)=>({base:baseline.cells[j],stress:c}));
   const computed=pairs.filter(p=>p.base.status==="COMPUTED"&&p.stress.status==="COMPUTED");
   const n=pairs.length,complete=computed.length===n&&n>0;
   return {scenarioIndex:s.scenarioIndex,expectedPairs:n,computedPairs:computed.length,status:complete?"COMPLETE":"INCOMPLETE",metrics:complete?{meanReturnChangePercentagePoints:safe(comparison.meanReturnDeltaPct),fractionFoldsWithLowerReturn:computed.filter(p=>p.stress.strategy.returnPct<p.base.strategy.returnPct).length/n,positiveToNonPositiveFoldCount:computed.filter(p=>p.base.strategy.returnPct>0&&p.stress.strategy.returnPct<=0).length,worstReturnChangePercentagePoints:safe(Math.min(...comparison.pairs.map(p=>p.returnDeltaPct)))}:null};
  });
  const body={schema:"HELIX_STRATEGY_DNA_V1",classification:"SYNTHETIC_REPLAYED_DEVELOPMENT_DESCRIPTORS",passportSha256:passport.passportSha256,reportSha256:passport.reportSha256,datasetSha256:passport.dataset.sha256,declaredImplementationSha:expectedImplementationSha,strategy:passport.strategy,status:report.status,policy:{lookbackBars:policy.lookbackBars,holdingBars:policy.holdingBars,configuredExposureCapPct:policy.exposurePct,startingCapitalPerFoldUsd:policy.initialUsd},aggregation:"DESCRIPTIVE_INDEPENDENT_FOLD_STATISTICS_NOT_PORTFOLIO_RETURNS",profiles,stress,empiricalMarketExposure:null,sharpe:null,sortino:null,tailRisk:null,statisticalSignificance:null,compositeScore:null,portfolioReturnPct:null,holdoutEvaluated:false,implementationAttested:false,datasetVerified:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false};
  return freeze({...body,dnaSha256:hash(body)});
 }catch{return null;}
}
