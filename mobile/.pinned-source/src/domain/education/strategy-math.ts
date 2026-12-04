/**
 * VETO STRATEGY LAB 006: deterministic SYNTHETIC teaching experiment only.
 * No market data, exchange orders, real fill execution, funding, borrow costs,
 * volume constraints, bars beyond provided observations or tradable signals.
 */
export const SMA_WINDOWS=[3,5,8] as const;
export type SmaWindow=(typeof SMA_WINDOWS)[number];
export type SyntheticRegime="reversal"|"trend";
const clamp=(x:number,lo:number,hi:number)=>Number.isFinite(x)?Math.min(hi,Math.max(lo,x)):lo;
export function createSyntheticPriceSeries(regime:SyntheticRegime="reversal"):number[]{
  const prices=[100];
  const train=[0.018,-0.007,0.012,0.009,-0.004,0.013,-0.006,0.008,0.003,-0.004];
  const reversal=[-0.024,0.009,-0.017,0.019,-0.022,0.007,0.018,-0.020,0.005,-0.014];
  const trend=[0.015,-0.005,0.011,0.004,0.012,-0.007,0.017,-0.004,0.009,0.005];
  for(let i=1;i<110;i++){
    const source=i<=63?train:(regime==="trend"?trend:reversal);
    const ret=source[(i-1)%source.length]!;
    prices.push(Number((prices[i-1]!*(1+ret)).toFixed(7)));
  }
  return prices;
}
export function smaSignalAt(prices:number[],t:number,window:SmaWindow):0|1{
  // Signal for the holding interval close[t] -> close[t+1].
  // Decision uses only closes <= t-1, i.e. at least one completed bar earlier.
  if(!Number.isInteger(t)||t<window||t>=prices.length)return 0;
  const past=prices.slice(t-window,t);
  if(past.length!==window||past.some(p=>!Number.isFinite(p)||p<=0))return 0;
  const sma=past.reduce((a,b)=>a+b,0)/window;
  return prices[t-1]!>sma?1:0;
}
export type StrategyRun={
  gainPct:number;grossGainPct:number;maxDrawdownPct:number;
  positionChanges:number;activePeriods:number;feePaidUnits:number;
  equityCurve:number[];positions:number[];
  firstHoldingIndex:number;lastHoldingIndex:number;
};
export function runSmaLongFlat(prices:number[],window:SmaWindow,start:number,end:number,feeBps:number):StrategyRun {
  if(start<window||end>=prices.length-1||start>end)throw new Error("Invalid evaluation span");
  const fee=clamp(feeBps,0,100)/10000;
  let equity=1,gross=1,peak=1,maxDrawdown=0,position:0|1=0;
  let positionChanges=0,activePeriods=0,feePaidUnits=0;
  const equityCurve=[1],positions: number[]=[];
  for(let t=start;t<=end;t++){
    const next=smaSignalAt(prices,t,window);
    if(next!==position){
      const charge=equity*fee;
      equity-=charge;feePaidUnits+=charge;positionChanges++;
    }
    position=next;positions.push(next);
    if(position===1){
      activePeriods++;
      const ret=prices[t+1]!/prices[t]!-1;
      gross*=1+ret;
      equity*=1+ret;
    }
    peak=Math.max(peak,equity);
    maxDrawdown=Math.max(maxDrawdown,peak>0?(peak-equity)/peak:0);
    equityCurve.push(equity);
  }
  // Positions reset at the end of each educational segment; the model charges
  // a final one-way fee so comparisons use independent IS/OOS portfolios.
  if(position===1){const charge=equity*fee;equity-=charge;feePaidUnits+=charge;positionChanges++;}
  equityCurve[equityCurve.length-1]=equity;
  maxDrawdown=Math.max(maxDrawdown,peak>0?(peak-equity)/peak:0);
  return {gainPct:(equity-1)*100,grossGainPct:(gross-1)*100,maxDrawdownPct:maxDrawdown*100,
    positionChanges,activePeriods,feePaidUnits,equityCurve,positions,
    firstHoldingIndex:start,lastHoldingIndex:end};
}
export function runPassiveHold(prices:number[],start:number,end:number,feeBps:number):StrategyRun {
  if(start<0||end>=prices.length-1||start>end)throw new Error("Invalid evaluation span");
  const fee=clamp(feeBps,0,100)/10000;
  let equity=1-fee,peak=1,maxDrawdown=0;
  const curve=[1];let activePeriods=0;
  for(let t=start;t<=end;t++){
    equity*=prices[t+1]!/prices[t]!;activePeriods++;
    peak=Math.max(peak,equity);
    maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak);
    curve.push(equity);
  }
  const gross=prices[end+1]!/prices[start]!;
  const charge=equity*fee;
  equity-=charge;
  curve[curve.length-1]=equity;
  maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak);
  return {gainPct:(equity-1)*100,grossGainPct:(gross-1)*100,maxDrawdownPct:maxDrawdown*100,
    positionChanges:2,activePeriods,feePaidUnits:fee+charge,equityCurve:curve,
    positions:Array.from({length:activePeriods},()=>1),firstHoldingIndex:start,lastHoldingIndex:end};
}
export function runSyntheticStrategyExperiment(input:{feeBps:number;trainSharePct:number;regime:SyntheticRegime}){
  const feeBps=clamp(input.feeBps,0,100);
  const trainSharePct=clamp(input.trainSharePct,45,75);
  const regime=input.regime==="trend"?"trend":"reversal";
  const prices=createSyntheticPriceSeries(regime);
  const firstHoldingIndex=12;
  // Temporal split: training position returns end before holdout returns start.
  const splitIndex=Math.round(prices.length*trainSharePct/100);
  const trainEnd=splitIndex-1,testStart=splitIndex,testEnd=prices.length-2;
  const candidates=SMA_WINDOWS.map(window=>({
    window,training:runSmaLongFlat(prices,window,firstHoldingIndex,trainEnd,feeBps)
  }));
  // ONLY TRAINING returns are used to pick the window. Holdout is never consulted.
  const selected=candidates.reduce((best,current)=>
    current.training.gainPct>best.training.gainPct+1e-9?current:best,candidates[0]!);
  const holdout=runSmaLongFlat(prices,selected.window,testStart,testEnd,feeBps);
  const holdoutBaseline=runPassiveHold(prices,testStart,testEnd,feeBps);
  const trainingBaseline=runPassiveHold(prices,firstHoldingIndex,trainEnd,feeBps);
  return {regime,feeBps,trainSharePct,prices,firstHoldingIndex,splitIndex,trainEnd,testStart,testEnd,
    candidates,selectedWindow:selected.window,selectedTraining:selected.training,holdout,
    trainingBaseline,holdoutBaseline,
    holdoutBeatsBaseline:holdout.gainPct>holdoutBaseline.gainPct,
    verdict:"NOT_PROVEN" as const};
}
