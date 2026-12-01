/**
 * Risk-first PAPER entry preview; does not place or amend any order.
 * Uses hypothetical long 1x positions with existing virtual execution assumptions.
 * Results depend on a user-supplied price, not a claimed live venue quote.
 */
export type PaperRiskPlan = {
  entryPrice:number;equityUsd:number;budgetPct:number;stopPct:number;targetPct:number;
  riskBudgetUsd:number;maximumNotionalUsd:number;requestedNotionalUsd:number;
  quantity:number;entryFillPrice:number;entryFeeUsd:number;exitStopFillPrice:number;
  exitTargetFillPrice:number;stopLossUsd:number;targetGainUsd:number;
  effectiveRiskPct:number;estimatedMaxExposurePct:number;limitedBy:"RISK"|"EXPOSURE";
  rewardRisk:number;
};
const num=(v:number)=>Number.isFinite(v);
const FEE=0.001,SLIPPAGE=0.0005,EXPOSURE=0.25;
export function planPaperEntry(
 equityUsd:number,entryPrice:number,budgetPct:number,stopPct:number,targetPct:number,
):PaperRiskPlan|null {
 if(![equityUsd,entryPrice,budgetPct,stopPct,targetPct].every(num)
    ||equityUsd<100||equityUsd>1e9||entryPrice<=0||entryPrice>1e9
    ||budgetPct<0.25||budgetPct>2
    ||stopPct<0.25||stopPct>3
    ||targetPct<0.25||targetPct>10)return null;
 const riskBudgetUsd=equityUsd*budgetPct/100;
 const stopReference=entryPrice*(1-stopPct/100);
 const targetReference=entryPrice*(1+targetPct/100);
 const buyFill=entryPrice*(1+SLIPPAGE);
 const stopFill=stopReference*(1-SLIPPAGE);
 const targetFill=targetReference*(1-SLIPPAGE);
 // Worker virtual BUY model: qty = notional / (mark*1.0005).
 // Costs include entry + exit fees and the same 5 bps adverse slippage.
 const stopProceedsPerNotional=(stopFill/buyFill)*(1-FEE);
 const targetProceedsPerNotional=(targetFill/buyFill)*(1-FEE);
 const lossPerNotional=(1+FEE)-stopProceedsPerNotional;
 const gainPerNotional=targetProceedsPerNotional-(1+FEE);
 if(lossPerNotional<=0 || !num(lossPerNotional))return null;
 const maxByRisk=riskBudgetUsd/lossPerNotional;
 const maxByExposure=equityUsd*EXPOSURE;
 const maxByCash=equityUsd/(1+FEE);
 const notional=Math.min(maxByRisk,maxByExposure,maxByCash);
 if(!num(notional)||notional<1)return null;
 const quantity=notional/buyFill;
 const stopLossUsd=notional*lossPerNotional;
 const targetGainUsd=notional*gainPerNotional;
 return {
  entryPrice,equityUsd,budgetPct,stopPct,targetPct,
  riskBudgetUsd,maximumNotionalUsd:Math.min(maxByExposure,maxByCash),
  requestedNotionalUsd:notional,quantity,entryFillPrice:buyFill,
  entryFeeUsd:notional*FEE,exitStopFillPrice:stopFill,
  exitTargetFillPrice:targetFill,stopLossUsd,targetGainUsd,
  effectiveRiskPct:stopLossUsd/equityUsd*100,
  estimatedMaxExposurePct:notional/equityUsd*100,
  limitedBy:maxByRisk<=maxByExposure?"RISK":"EXPOSURE",
  rewardRisk:Math.max(0,targetGainUsd)/stopLossUsd,
 };
}
