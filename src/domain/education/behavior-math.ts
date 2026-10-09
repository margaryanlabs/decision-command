/**
 * VETO Academy Behavior Lab 008.
 * Non-diagnostic thought experiments with *invented* outcomes, not trading advice.
 * Do not infer a person's psychological traits from scenario selections.
 */
const finite=(n:number,low:number,high:number)=>Number.isFinite(n)?Math.max(low,Math.min(high,n)):low;
export type Frame="gain"|"loss";
export function framingExperiment(frame:Frame){
  // Both wordings imply the SAME final-wealth choice set, not the same risk.
  // Sure: 300 wealth. Lottery: 50% wealth 600, 50% wealth 0.
  const startWealth=frame==="gain"?0:1000;
  const sureGain=frame==="gain"?300:-700;
  const lotteryGainHigh=frame==="gain"?600:-400;
  const lotteryGainLow=frame==="gain"?0:-1000;
  const sureFinalWealth=startWealth+sureGain;
  const lotteryFinalHigh=startWealth+lotteryGainHigh;
  const lotteryFinalLow=startWealth+lotteryGainLow;
  return {frame,startWealth,sureGain,lotteryGainHigh,lotteryGainLow,
    sureFinalWealth,lotteryFinalHigh,lotteryFinalLow,
    lotteryExpectedWealth:.5*lotteryFinalHigh+.5*lotteryFinalLow,
    sureExpectedWealth:sureFinalWealth};
}
export function sunkCostExperiment(pastSpend:number,futureRevenue:number,futureCost:number){
  const past=finite(pastSpend,0,1_000_000);
  const revenue=finite(futureRevenue,0,1_000_000);
  const cost=finite(futureCost,0,1_000_000);
  const incrementalFutureNet=revenue-cost;
  // Historical book total shown only as retrospective, not decision criterion.
  const lifetimeAccountingNet=revenue-cost-past;
  return {past,revenue,cost,incrementalFutureNet,lifetimeAccountingNet,
    // A positive value is NOT an instruction to invest: uncertain forecasts,
    // opportunity costs and constraints aren't included.
    forwardValueKnown:false as const};
}
export function turnoverFrictionExperiment(
  cyclesFew:number,cyclesMany:number,roundTripFeeBps:number,constantTurnoverBase:number
){
  const few=Math.round(finite(cyclesFew,0,1000));
  const many=Math.round(finite(cyclesMany,0,1000));
  const feeBps=finite(roundTripFeeBps,0,1000);
  const base=finite(constantTurnoverBase,0,1_000_000);
  const feeEachCycle=base*feeBps/10000;
  const fewFee=feeEachCycle*few;
  const manyFee=feeEachCycle*many;
  return {few,many,feeBps,base,feeEachCycle,fewFee,manyFee,
    difference:manyFee-fewFee,
    fewCostPctOfFixedBase:few*feeBps/100,
    manyCostPctOfFixedBase:many*feeBps/100,
    // These are simple additive trading frictions, NOT portfolio returns.
    simulatedReturn:false as const};
}
