/**
 * VETO PAPER / COUNTERFACTUAL STRATEGY SIMULATOR
 *
 * Read-only, ex-post "what if?" with recorded virtual BUY cost/quantity and
 * completed public venue bars. It DOES NOT fit, trade, optimize, or validate
 * alpha. Conservative OHLC stop-first priority when both thresholds touch.
 * It is deliberately NOT a replay of the actual autonomous model logic.
 */
import type {Candle} from "@/data/market/market-intelligence";
import type {ReplayTrade} from "@/domain/paper-trade-replay";

export type PaperSimulationParameters={
 stopPct:number;targetPct:number;maxBars:number;
};
export const PAPER_SIM_PRESETS = [
 {id:"TIGHT",name:"Tight",stopPct:0.5,targetPct:1,maxBars:8},
 {id:"BASELINE",name:"Baseline",stopPct:0.75,targetPct:1.25,maxBars:16},
 {id:"PATIENT",name:"Patient",stopPct:1.5,targetPct:3,maxBars:24},
] as const;
export type PaperSimulationReason=
 "WAITING_FOR_ENTRY"|"ENTRY_BAR_UNAVAILABLE"|"NO_POST_ENTRY_BARS"|
 "OBSERVING"|"SOURCE_GAP"|"STOP"|"TAKE_PROFIT"|"TIME_LIMIT";
export type PaperSimResult={
 reason:PaperSimulationReason;status:"WAITING"|"INCOMPLETE"|"OPEN"|"EXITED";
 entryAt:number;entryPrice:number;entryCostUsd:number;entryFeeUsd:number;
 quantity:number;stopLevel:number;targetLevel:number;
 barsObserved:number;simulatedExitAt:number|null;simulatedExitPrice:number|null;
 modeledExitFeeUsd:number|null;modeledNetPnlUsd:number|null;
 ambiguityStopFirst:boolean;feeBps:number;slippageBps:number;
};
const FEE=0.001,SLIPPAGE=0.0005;
const finite=(n:number)=>typeof n==="number"&&Number.isFinite(n);
function parametersValid(p:PaperSimulationParameters){
 return finite(p.stopPct)&&p.stopPct>=0.25&&p.stopPct<=3&&
   finite(p.targetPct)&&p.targetPct>=0.25&&p.targetPct<=10&&
   Number.isInteger(p.maxBars)&&p.maxBars>=1&&p.maxBars<=24;
}
function fail(base:PaperSimResult,reason:PaperSimulationReason,status:PaperSimResult["status"]):PaperSimResult{
 return {...base,reason,status};
}
export function simulatePaperAlternative(
 trade:ReplayTrade,
 completedBars:readonly Candle[],
 p:PaperSimulationParameters,
 span:number,
):PaperSimResult|null{
 const entryAt=trade.start,entry=trade.entry;
 if(!parametersValid(p)||!finite(span)||span<=0||
   !finite(entryAt)||entryAt<=0||!finite(entry.qty)||entry.qty<=0||
   !finite(entry.modeled_price)||entry.modeled_price<=0||
   !finite(entry.fee_usd)||entry.fee_usd<0)return null;
 const entryPrice=entry.modeled_price,quantity=entry.qty;
 const isShort=entry.side==="SELL_SHORT";
 if(!isShort&&entry.side!=="BUY")return null;
 const entryFeeUsd=entry.fee_usd;
 const entryCostUsd=quantity*entryPrice+entryFeeUsd;
 const stopLevel=entryPrice*(isShort?1+p.stopPct/100:1-p.stopPct/100);
 const targetLevel=entryPrice*(isShort?1-p.targetPct/100:1+p.targetPct/100);
 const base:PaperSimResult={
  reason:"WAITING_FOR_ENTRY",status:"WAITING",entryAt,entryPrice,entryCostUsd,
  entryFeeUsd,quantity,stopLevel,targetLevel,barsObserved:0,
  simulatedExitAt:null,simulatedExitPrice:null,
  modeledExitFeeUsd:null,modeledNetPnlUsd:null,ambiguityStopFirst:false,
  feeBps:10,slippageBps:5,
 };
 // Only trust ascending, completed non-duplicated OHLC candles as provided by
 // verifiedReplayBars. A malformed/duplicate source is not simulatable.
 for(let i=0;i<completedBars.length;i++){
  const c=completedBars[i]!;
  if(![c.openTime,c.closeTime,c.open,c.high,c.low,c.close].every(finite)||
    c.low<=0||c.high<c.low||c.low>Math.min(c.open,c.close)||
    c.high<Math.max(c.open,c.close)||c.closeTime<c.openTime||
    c.closeTime>c.openTime+span||
    (i>0&&c.openTime<=completedBars[i-1]!.openTime))
   return fail(base,"SOURCE_GAP","INCOMPLETE");
 }
 const containing=completedBars.findIndex(c=>c.openTime<=entryAt&&c.closeTime>=entryAt);
 if(containing<0){
   // Not seen yet? Avoid mislabeling frames before entry as missing evidence.
   if(completedBars.length===0||completedBars.at(-1)!.closeTime<entryAt)
     return fail(base,"WAITING_FOR_ENTRY","WAITING");
   return fail(base,"ENTRY_BAR_UNAVAILABLE","INCOMPLETE");
 }
 let observed=0;
 for(let i=containing+1;i<completedBars.length;i++){
   const c=completedBars[i]!,prior=completedBars[i-1]!;
   // A missing bar means we cannot know whether STOP or TP was touched.
   if(c.openTime-prior.openTime!==span)
     return {...fail(base,"SOURCE_GAP","INCOMPLETE"),barsObserved:observed};
   observed++;
   const stopTouch=isShort?c.high>=stopLevel:c.low<=stopLevel;
   const targetTouch=isShort?c.low<=targetLevel:c.high>=targetLevel;
   const timeLimit=observed>=p.maxBars;
   if(stopTouch||targetTouch||timeLimit){
     const reason:PaperSimulationReason=stopTouch?"STOP":targetTouch?"TAKE_PROFIT":"TIME_LIMIT";
     // Stop gap gets worse OPEN, profitable gap gets at most TARGET. OHLC
     // cannot establish the chronological ordering of both extremes.
     const trigger=stopTouch?(isShort?Math.max(c.open,stopLevel):Math.min(c.open,stopLevel)):
       targetTouch?targetLevel:c.close;
     const exitPrice=trigger*(isShort?1+SLIPPAGE:1-SLIPPAGE);
     const exitFee=quantity*exitPrice*FEE;
     const pnl=isShort
       ?quantity*entryPrice-entryFeeUsd-quantity*exitPrice-exitFee
       :quantity*exitPrice-exitFee-entryCostUsd;
     return {...base,status:"EXITED",reason,barsObserved:observed,
       simulatedExitAt:c.closeTime,simulatedExitPrice:exitPrice,
       modeledExitFeeUsd:exitFee,modeledNetPnlUsd:pnl,
       ambiguityStopFirst:stopTouch&&targetTouch};
   }
 }
 return {...fail(base,observed>0?"OBSERVING":"NO_POST_ENTRY_BARS","OPEN"),barsObserved:observed};
}
export function recordedPaperOutcome(trade:ReplayTrade,cursor:number):number|null {
 if(!trade.exit||!finite(cursor)||cursor<trade.end!||
    !finite(trade.exit.realized_pnl_delta))return null;
 return trade.exit.realized_pnl_delta;
}
/** Paired comparisons require both outcomes already observable, otherwise no delta. */
export function observedCounterfactualDelta(
 recorded:number|null,alternative:PaperSimResult|null,
):number|null{
 if(recorded===null||!alternative||alternative.status!=="EXITED"||
   alternative.modeledNetPnlUsd===null)return null;
 return alternative.modeledNetPnlUsd-recorded;
}
