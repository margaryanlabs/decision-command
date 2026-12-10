import {createHash} from "node:crypto";
import {admitHelixExperiment} from "./veto-helix-dataset-admission.mjs";
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const bounded=(x,min,max)=>finite(x)&&x>=min&&x<=max;
const integer=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const immutable=x=>{if(x&&typeof x==="object"&&!Object.isFrozen(x)){for(const v of Object.values(x))immutable(v);Object.freeze(x);}return x;};
/** Synthetic, long/cash, open-to-open reference simulation. No live strategy, order,
 * execution price, margin model, settlement data or empirical profitability claim. */
export function runHelixReferenceBacktest(manifest,rows,expectedSha256,planInput,config){
 if(manifest?.datasetKind!=="SYNTHETIC"||!Array.isArray(rows)||rows.length>20000||!config)return null;
 const {foldIndex,lookbackBars,holdingBars,initialUsd,exposurePct,feeBps,slippageBps,fundingStressBpsPerBar}=config;
 if(!integer(foldIndex,1,256)||!integer(lookbackBars,1,200)||!integer(holdingBars,1,100)||!bounded(initialUsd,100,1e9)||!bounded(exposurePct,1,25)||![feeBps,slippageBps,fundingStressBpsPerBar].every(x=>bounded(x,0,100)))return null;
 const snapshot=rows.map(r=>r&&({...r}));
 const admitted=admitHelixExperiment(manifest,snapshot,expectedSha256,planInput);
 if(!admitted||foldIndex>admitted.plan.folds.length||holdingBars+1>admitted.plan.horizonBars)return null;
 const window=admitted.plan.folds[foldIndex-1].developmentTest,step=admitted.plan.intervalMs;
 const count=(window.end-window.start)/step;
 if(count>2000)return null;
 const offset=(window.start-admitted.manifest.start)/step;
 const open=i=>snapshot[offset+i].open;
 const slots=[];
 // Both strategy and benchmark share decision opportunities, warmup, holding and costs.
 for(let i=lookbackBars+1;i<count&&window.start+i*step<window.decisionEndExclusive;i+=holdingBars+2){
  const decisionAt=window.start+i*step;
  const history=admitted.readDevelopmentHistory(foldIndex,"developmentTest",decisionAt);
  if(!history||history.length!==i||i+1+holdingBars>=count)return null;
  const last=history.at(-1),prior=history[history.length-1-lookbackBars];
  slots.push({decisionAt,signal:last.close>prior.close,entry:i+1,exit:i+1+holdingBars});
 }
 if(!slots.length)return null;
 const policy={foldIndex,lookbackBars,holdingBars,initialUsd,exposurePct,feeBps,slippageBps,fundingStressBpsPerBar};
 function simulate(alwaysLong){
  let balance=initialUsd,position=null,peak=initialUsd,maxDrawdownPct=0,costs={feesUsd:0,slippageUsd:0,modeledFundingDebitUsd:0};
  const trades=[],equityCurve=[],byEntry=new Map(slots.map(s=>[s.entry,s]));
  const fee=feeBps/10000,slip=slippageBps/10000,funding=fundingStressBpsPerBar/10000;
  for(let i=0;i<count;i++){
   const at=window.start+i*step,reference=open(i);
   if(position&&i===position.exit){
    const p=position,exitPrice=reference*(1-slip),exitFee=p.quantity*exitPrice*fee;
    const fundingDebit=p.notional*funding*holdingBars;
    const gross=(reference-p.entryReference)*p.quantity;
    const slippage=(p.entryPrice-p.entryReference+reference-exitPrice)*p.quantity;
    const fees=p.entryFee+exitFee,net=gross-slippage-fees-fundingDebit;
    balance=p.startBalance+net;
    if(![balance,gross,slippage,fees,fundingDebit,net,exitPrice].every(finite)||balance<=0)return null;
    costs.feesUsd+=fees;costs.slippageUsd+=slippage;costs.modeledFundingDebitUsd+=fundingDebit;
    trades.push({decisionAt:p.decisionAt,entryAt:window.start+p.entry*step,exitAt:at,entryReference:p.entryReference,exitReference:reference,entryPrice:p.entryPrice,exitPrice,quantity:p.quantity,grossPnlUsd:gross,feesUsd:fees,slippageUsd:slippage,modeledFundingDebitUsd:fundingDebit,netPnlUsd:net,balanceUsd:balance});
    position=null;
   }
   const slot=byEntry.get(i);
   if(slot&&(alwaysLong||slot.signal)){
    const notional=balance*exposurePct/100,entryPrice=reference*(1+slip),quantity=notional/entryPrice,entryFee=notional*fee;
    if(position||![notional,entryPrice,quantity,entryFee].every(finite)||quantity<=0)return null;
    position={...slot,startBalance:balance,notional,entryReference:reference,entryPrice,quantity,entryFee};
   }
   // Mark at observed open with modeled immediate exit costs, no intrabar path assumption.
   const equity=position?position.startBalance+(reference*(1-slip)-position.entryPrice)*position.quantity-position.entryFee-reference*(1-slip)*position.quantity*fee-position.notional*funding*(i-position.entry):balance;
   if(!finite(equity)||equity<=0)return null;
   peak=Math.max(peak,equity);maxDrawdownPct=Math.max(maxDrawdownPct,(1-equity/peak)*100);
   equityCurve.push({at,equityUsd:equity});
  }
  if(position||!Object.values(costs).every(finite))return null;
  const returnPct=(balance/initialUsd-1)*100;
  if(!finite(returnPct))return null;
  return {endingUsd:balance,returnPct,maxDrawdownPct,tradeCount:trades.length,costs,trades,equityCurve};
 }
 const strategy=simulate(false),benchmark=simulate(true);
 if(!strategy||!benchmark)return null;
 const identity=digest(["HELIX_REFERENCE_BACKTEST_V1",admitted.identity,policy]);
 return immutable({schema:"HELIX_REFERENCE_BACKTEST_V1",classification:"SYNTHETIC_MODELED_PRICE_AND_COSTS",identity,datasetSha256:admitted.sha256,experimentIdentity:admitted.identity,policy,window,fillModel:"NEXT_GRID_OPEN_AFTER_DECISION",fundingModel:"ASSUMED_NONNEGATIVE_DEBIT_PER_HELD_BAR_NOT_SETTLED_FUNDING",benchmarkModel:"ALWAYS_LONG_SAME_ELIGIBLE_SLOTS",drawdownModel:"OPEN_MARK_WITH_MODELED_EXIT_COSTS_NOT_INTRABAR",decisionCount:slots.length,strategy,benchmark,excessReturnPct:strategy.returnPct-benchmark.returnPct,sourceAttested:false,datasetVerified:false,validatedProfitability:false,paperAuthorized:false,liveAuthorized:false});
}
