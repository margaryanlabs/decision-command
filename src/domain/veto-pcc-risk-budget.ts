import {tradeRiskPreview} from "./veto-trade-risk-preview.ts";
export type RiskBudgetInput={
 equity:number;dayStart:number;peak:number;reservedRisk:number;grossNotional:number;symbolNotional:number;
 positionLimitPct:number;dailyLimitPct:number;drawdownLimitPct:number;concentrationLimitPct:number;grossLimitMultiple:number;
 side:"LONG"|"SHORT";entry:number;stop:number;notional:number;costPct:number;
};
const bounded=(x:unknown,min:number,max:number):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
export function reviewPersonalRiskBudget(x:RiskBudgetInput){
 if(!x||![x.equity,x.dayStart,x.peak].every(v=>bounded(v,.01,1e9))||x.peak<Math.max(x.equity,x.dayStart)||
 ![x.reservedRisk,x.grossNotional,x.symbolNotional].every(v=>bounded(v,0,1e12))||x.symbolNotional>x.grossNotional||
 ![x.positionLimitPct,x.dailyLimitPct,x.drawdownLimitPct].every(v=>bounded(v,.01,100))||
 !bounded(x.concentrationLimitPct,.01,1000)||!bounded(x.grossLimitMultiple,.01,125)||!bounded(x.costPct,0,20))return null;
 const preview=tradeRiskPreview({side:x.side,entry:x.entry,stop:x.stop,positionUsd:x.notional,accountEquityUsd:x.equity,estimatedRoundTripCostPct:x.costPct,maxAccountRiskPct:x.positionLimitPct});
 if(!preview)return null;
 // Use unrounded values for limit comparisons, not rounded presentation metrics.
 const unitLoss=Math.abs(x.entry-x.stop)/x.entry+x.costPct/100;
 const proposedLoss=x.notional*unitLoss;
 const dailyLoss=Math.max(0,x.dayStart-x.equity),drawdown=x.peak-x.equity;
 const buffers={
  position:x.equity*x.positionLimitPct/100,
  daily:x.dayStart*x.dailyLimitPct/100-dailyLoss-x.reservedRisk,
  drawdown:x.peak*x.drawdownLimitPct/100-drawdown-x.reservedRisk,
  concentration:x.equity*x.concentrationLimitPct/100-x.symbolNotional,
  gross:x.equity*x.grossLimitMultiple-x.grossNotional,
 };
 const capacities={position:buffers.position/unitLoss,daily:buffers.daily/unitLoss,drawdown:buffers.drawdown/unitLoss,concentration:buffers.concentration,gross:buffers.gross};
 if(![proposedLoss,unitLoss,...Object.values(capacities)].every(Number.isFinite)||unitLoss<=0)return null;
 const checks=(Object.keys(capacities) as (keyof typeof capacities)[]).map(key=>({key,remainingNotional:Math.max(0,capacities[key]),exceeded:key==="position"||key==="daily"||key==="drawdown"?proposedLoss>buffers[key]:x.notional>buffers[key]}));
 const ceiling=Math.floor(Math.max(0,Math.min(1e9,...Object.values(capacities)))*100)/100;
 return {scope:"MANUAL_SESSION_RISK_MODEL" as const,state:checks.some(c=>c.exceeded)?"LIMIT_EXCEEDED" as const:"MODEL_REVIEW_ONLY" as const,checks,ceiling,proposedLoss,dailyLoss,drawdown,remainingDaily:Math.max(0,buffers.daily),remainingDrawdown:Math.max(0,buffers.drawdown),symbolExposurePct:(x.symbolNotional+x.notional)/x.equity*100,grossMultiple:(x.grossNotional+x.notional)/x.equity,verifiedAccount:false as const,firewallAdmission:"NOT_REQUESTED" as const,authorizesTrade:false as const};
}
