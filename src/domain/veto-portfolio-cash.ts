/** USD cash is a funding balance, not a traded instrument. All outputs are hypothetical. */
export type CashAllocation={baseUsd:number;proposedUsd:number};
export type CashPosition={instrumentId:string;baseUsd:number;proposedUsd:number;shockPct:number};
export type CashLimits={maxWeightPct:number;maxStressLossPct:number;maxTurnoverPct:number};
const finiteNonnegative=(n:number)=>Number.isFinite(n)&&n>=0;
const validPct=(n:number)=>finiteNonnegative(n)&&n<=100;
export function cashAwarePortfolio(rows:readonly CashPosition[],cash:CashAllocation){
  if(rows.length>30||!finiteNonnegative(cash.baseUsd)||!finiteNonnegative(cash.proposedUsd))return null;
  const seen=new Set<string>();
  for(const r of rows){
    if(!r.instrumentId||seen.has(r.instrumentId)||!finiteNonnegative(r.baseUsd)||!finiteNonnegative(r.proposedUsd)||!Number.isFinite(r.shockPct)||r.shockPct< -100)return null;
    seen.add(r.instrumentId);
  }
  const measure=(key:"baseUsd"|"proposedUsd")=>{
    const invested=rows.reduce((n,r)=>n+r[key],0),cashUsd=cash[key],total=invested+cashUsd;
    if(!Number.isFinite(total)||total<=0)return null;
    const weights=rows.map(r=>r[key]/total*100);
    const impact=rows.map(r=>r[key]*(r.shockPct/100));
    const pnl=impact.reduce((n,v)=>n+v,0),stressedTotal=total+pnl,returnPct=pnl/total*100;
    if(![pnl,stressedTotal,returnPct].every(Number.isFinite))return null;
    const hhi=invested>0?rows.reduce((n,r)=>n+(r[key]/invested)**2,0):0;
    return {total,weights,impact,pnl,stressedTotal,returnPct,largestWeightPct:Math.max(0,...weights),cashUsd,cashWeightPct:cashUsd/total*100,effectiveHoldings:hhi>0?1/hhi:null};
  };
  const base=measure("baseUsd"),proposed=measure("proposedUsd");
  const comparable=base!==null&&proposed!==null&&Math.abs(base.total-proposed.total)<=0.005;
  const buys=rows.reduce((n,r)=>n+Math.max(0,r.proposedUsd-r.baseUsd),0);
  const sells=rows.reduce((n,r)=>n+Math.max(0,r.baseUsd-r.proposedUsd),0);
  const grossTradedUsd=buys+sells;
  const turnoverPct=comparable&&base&&Number.isFinite(grossTradedUsd)?Math.max(buys,sells)/base.total*100:null;
  return {base,proposed,buys,sells,grossTradedUsd,turnoverPct,authorizesTrade:false as const};
}
export function cashAwareRebalance(rows:readonly CashPosition[],cash:CashAllocation,feeBps:number){
  const result=cashAwarePortfolio(rows,cash);
  if(!result?.base||!result.proposed||result.turnoverPct===null||!Number.isFinite(feeBps)||feeBps<0||feeBps>1000)return null;
  const {base,proposed,buys,sells,grossTradedUsd}=result;
  const feeUsd=grossTradedUsd*feeBps/10000;
  const availableCash=cash.baseUsd+sells-buys;
  if(!Number.isFinite(feeUsd)||!Number.isFinite(availableCash)||feeUsd>base.total)return null;
  const cashAfterFees=availableCash-feeUsd;
  return {buys,sells,grossTradedUsd,oneWayTurnoverPct:result.turnoverPct,feeUsd,netCapitalUsd:base.total-feeUsd,
    cashAfterFees,additionalCashRequiredUsd:Math.max(0,-cashAfterFees),cashTargetShortfallUsd:Math.max(0,cash.proposedUsd-cashAfterFees),
    changes:rows.map((r,i)=>({instrumentId:r.instrumentId,deltaUsd:r.proposedUsd-r.baseUsd,driftPctPoints:proposed.weights[i]!-base.weights[i]!}))};
}
export function cashAwarePolicy(rows:readonly CashPosition[],cash:CashAllocation,limits:CashLimits){
  if(![limits.maxWeightPct,limits.maxStressLossPct,limits.maxTurnoverPct].every(validPct))return null;
  const result=cashAwarePortfolio(rows,cash);
  if(!result?.base||!result.proposed)return null;
  const check=(id:"concentration"|"stress"|"turnover",value:number|null,limit:number)=>({id,value,limit,status:value===null||!Number.isFinite(value)?"UNAVAILABLE" as const:value>limit+1e-9?"BREACH" as const:"WITHIN_LIMIT" as const});
  const checks=[check("concentration",result.proposed.largestWeightPct,limits.maxWeightPct),check("stress",Math.max(0,-result.proposed.returnPct),limits.maxStressLossPct),check("turnover",result.turnoverPct,limits.maxTurnoverPct)];
  return {base:result.base,proposed:result.proposed,checks,status:checks.some(r=>r.status==="BREACH")?"BREACH" as const:checks.some(r=>r.status==="UNAVAILABLE")?"INCOMPLETE" as const:"WITHIN_LIMITS" as const,authorizesTrade:false as const};
}
