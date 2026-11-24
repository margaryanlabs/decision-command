/** User-defined policy checks on hypothetical long-only USD allocations. No order authority. */
export type PolicyLimits={maxWeightPct:number;maxStressLossPct:number;maxTurnoverPct:number};
export type PolicyInput={baseUsd:number;proposedUsd:number;shockPct:number;instrumentId:string};
const validPct=(value:number)=>Number.isFinite(value)&&value>=0&&value<=100;
const EPS=1e-9;
export function portfolioPolicyReview(rows:readonly PolicyInput[],limits:PolicyLimits){
  if(!rows.length||rows.length>30||!Object.values(limits).every(validPct))return null;
  const ids=new Set<string>();
  for(const row of rows){
    if(!row.instrumentId||ids.has(row.instrumentId)||!Number.isFinite(row.baseUsd)||!Number.isFinite(row.proposedUsd)||!Number.isFinite(row.shockPct)||row.baseUsd<0||row.proposedUsd<0||row.shockPct< -100)return null;
    ids.add(row.instrumentId);
  }
  const metrics=(key:"baseUsd"|"proposedUsd")=>{
    const capital=rows.reduce((n,r)=>n+r[key],0);
    if(!Number.isFinite(capital)||capital<=0)return null;
    const weights=rows.map(r=>r[key]/capital);
    const lossPct=Math.max(0,-rows.reduce((n,r,i)=>n+weights[i]!*r.shockPct,0));
    const concentration=weights.reduce((n,w)=>n+w*w,0);
    if(!Number.isFinite(lossPct)||!Number.isFinite(concentration)||concentration<=0)return null;
    return {capital,maxWeightPct:Math.max(...weights)*100,lossPct,effectiveHoldings:1/concentration};
  };
  const base=metrics("baseUsd"),proposed=metrics("proposedUsd");
  if(!base||!proposed)return null;
  const sameCapital=Math.abs(base.capital-proposed.capital)<=0.005;
  const buys=rows.reduce((n,r)=>n+Math.max(0,r.proposedUsd-r.baseUsd),0);
  const sells=rows.reduce((n,r)=>n+Math.max(0,r.baseUsd-r.proposedUsd),0);
  const turnoverPct=sameCapital?Math.max(buys,sells)/base.capital*100:null;
  const check=(id:"concentration"|"stress"|"turnover",value:number|null,limit:number)=>({id,value,limit,status:value===null||!Number.isFinite(value)?"UNAVAILABLE" as const:value>limit+EPS?"BREACH" as const:"WITHIN_LIMIT" as const});
  const checks=[check("concentration",proposed.maxWeightPct,limits.maxWeightPct),check("stress",proposed.lossPct,limits.maxStressLossPct),check("turnover",turnoverPct,limits.maxTurnoverPct)];
  return {base,proposed,checks,status:checks.some(r=>r.status==="BREACH")?"BREACH" as const:checks.some(r=>r.status==="UNAVAILABLE")?"INCOMPLETE" as const:"WITHIN_LIMITS" as const,authorizesTrade:false as const};
}
