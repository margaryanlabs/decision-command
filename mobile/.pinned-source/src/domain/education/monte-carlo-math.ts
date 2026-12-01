/**
 * VETO Academy Risk Lab 007: reproducible independent binary-stake scenarios.
 * Explicitly NOT a model of market prices, notional-based brokerage fees,
 * liquidation, correlated shocks, debt obligations or validated trading risk.
 */
export type RiskAssumptions={
  winProbabilityPct:number; stakePct:number; payoutMultiple:number;
  feeBpsOfEquity:number; tradeCount:number; seed:number;
};
export type RiskPath={terminalEquity:number;maxDrawdownPct:number;hitHalfInitial:boolean};
const cap=(n:number,lo:number,hi:number)=>Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):lo;
const number=(n:number,lo:number,hi:number)=>cap(n,lo,hi);
const integer=(n:number,lo:number,hi:number)=>Math.round(cap(n,lo,hi));
function randomSequence(seed:number){
  let state=(Math.trunc(seed)>>>0)||0x9e3779b9;
  return ()=>{
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    return state/0x100000000;
  };
}
export function kellyFraction(winProbabilityPct:number,payoutMultiple:number){
  const p=cap(winProbabilityPct,0,100)/100;
  const b=cap(payoutMultiple,0.01,50);
  // Unconstrained optimum under independent, known binary wins and full stake loss.
  return (p*b-(1-p))/b;
}
export function simulateRiskPaths(raw:RiskAssumptions,pathCount=400){
  const config:RiskAssumptions={
    winProbabilityPct:number(raw.winProbabilityPct,0,100),
    stakePct:number(raw.stakePct,0,40),
    payoutMultiple:number(raw.payoutMultiple,0.2,5),
    feeBpsOfEquity:number(raw.feeBpsOfEquity,0,100),
    tradeCount:integer(raw.tradeCount,1,300),
    seed:integer(raw.seed,0,2147483647),
  };
  const n=integer(pathCount,20,2000);
  const p=config.winProbabilityPct/100;
  const stake=config.stakePct/100;
  const fee=config.feeBpsOfEquity/10000;
  const winMultiplier=1+stake*config.payoutMultiple-fee;
  const lossMultiplier=1-stake-fee;
  const expectedOneRoundReturnPct=(p*(winMultiplier-1)+(1-p)*(lossMultiplier-1))*100;
  // "Exact" expected terminal wealth under independent multiplicative outcomes;
  // this is NOT median wealth or expected log growth.
  const expectedTerminalEquity=100*Math.pow(1+expectedOneRoundReturnPct/100,config.tradeCount);
  const rand=randomSequence(config.seed);
  const paths:RiskPath[]=[];
  const allCurves:number[][]=[];
  let hitCount=0,sumMaxDd=0;
  for(let i=0;i<n;i++){
    let equity=100,peak=100,maxDrawdownPct=0,hitHalfInitial=false;
    const curve=[100];
    for(let j=0;j<config.tradeCount;j++){
      const won=rand()<p;
      equity*=won?winMultiplier:lossMultiplier;
      curve.push(equity);
      peak=Math.max(peak,equity);
      maxDrawdownPct=Math.max(maxDrawdownPct,100*(1-equity/peak));
      if(equity<=50)hitHalfInitial=true;
    }
    if(hitHalfInitial)hitCount++;
    sumMaxDd+=maxDrawdownPct;
    paths.push({terminalEquity:equity,maxDrawdownPct,hitHalfInitial});
    allCurves.push(curve);
  }
  const terminalLosses=paths.map(x=>100-x.terminalEquity).sort((a,b)=>a-b);
  const finalEquity=paths.map(x=>x.terminalEquity).sort((a,b)=>a-b);
  const empiricalQuantile=(sorted:number[],pct:number)=>
    sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(sorted.length*pct)-1))]!;
  const worstCount=Math.max(1,Math.ceil(.05*n));
  const worstLosses=terminalLosses.slice(-worstCount);
  const es95=worstLosses.reduce((s,l)=>s+l,0)/worstLosses.length;
  const q95Loss=empiricalQuantile(terminalLosses,.95);
  const steps=[...new Set([0,...Array.from({length:20},(_,i)=>Math.round((i+1)*config.tradeCount/20))])];
  const bands=steps.map(step=>{
    const sorted=allCurves.map(curve=>curve[step]!).sort((a,b)=>a-b);
    return {step,p10:empiricalQuantile(sorted,.1),p50:empiricalQuantile(sorted,.5),p90:empiricalQuantile(sorted,.9)};
  });
  return {
    config,n,winMultiplier,lossMultiplier,expectedOneRoundReturnPct,
    expectedTerminalEquity,
    theoreticalKellyFraction:kellyFraction(config.winProbabilityPct,config.payoutMultiple),
    pathHitRatePct:hitCount/n*100,hitCount,
    averageMaxDrawdownPct:sumMaxDd/n,
    terminalVaR95LossPct:q95Loss,
    terminalES95LossPct:es95,
    terminalMedianEquity:empiricalQuantile(finalEquity,.5),
    terminalP10Equity:empiricalQuantile(finalEquity,.1),
    terminalP90Equity:empiricalQuantile(finalEquity,.9),
    paths,bands,
    verdict:"NOT_A_FORECAST" as const,
  };
}
