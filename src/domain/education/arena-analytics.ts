/**
 * Historical Research Arena telemetry. All quantities are computed from the
 * *revealed*, cost-accounted virtual equity curves, not future market data.
 * Never use these descriptive statistics to claim independently verified alpha.
 */
import type {ArenaState,ArenaStrategy} from "./paper-arena.ts";

export type ArenaTelemetryPoint={
  step:number;time:number;label:string;
  equityUsd:number;benchmarkUsd:number;
  drawdownPct:number;benchmarkDrawdownPct:number;
  excessPctPoints:number;stepReturnPct:number;
};
export type ArenaReturnBin={range:string;count:number;lower:number;upper:number};
export type ArenaTelemetry={
  status:"HISTORICAL_SIMULATION_ONLY";
  sourceType:ArenaState["dataStatus"];n:number;points:ArenaTelemetryPoint[];
  histogram:ArenaReturnBin[];
  maxDrawdownPct:number;worstStepPct:number;bestStepPct:number;
  positiveStepSharePct:number;underwaterBars:number;excessEndPctPoints:number;
};

function percentChange(prev:number,next:number){
  if(!Number.isFinite(prev)||prev<=0||!Number.isFinite(next))throw new Error("Bad virtual equity series");
  return 100*(next/prev-1);
}
export function calculateArenaTelemetry(state:ArenaState,id:ArenaStrategy):ArenaTelemetry{
  const chosen=state.sessions[id],hold=state.sessions["buy-hold"];
  if(!chosen||!hold||!Number.isFinite(state.capitalUsd)||state.capitalUsd<=0||
     chosen.pointer!==hold.pointer||chosen.curve.length!==hold.curve.length)
    throw new Error("Unfair or invalid Arena telemetry comparison");
  const n=chosen.curve.length;
  if(!n)throw new Error("No observations in historical replay");
  let peak=state.capitalUsd,holdPeak=state.capitalUsd;
  let underwaterBars=0,positiveCount=0;
  let worstStepPct=0,bestStepPct=0,maxDrawdownPct=0;
  const returns:number[]=[];
  const points:ArenaTelemetryPoint[]=[];
  for(let i=0;i<n;i++){
    const c=chosen.curve[i]!,h=hold.curve[i]!;
    if(c.time!==h.time||!Number.isFinite(c.equityUsd)||!Number.isFinite(h.equityUsd)||
       c.equityUsd<0||h.equityUsd<0)throw new Error("Unaligned or nonfinite telemetry");
    peak=Math.max(peak,c.equityUsd);
    holdPeak=Math.max(holdPeak,h.equityUsd);
    const dd=(c.equityUsd/peak-1)*100,hd=(h.equityUsd/holdPeak-1)*100;
    if(dd<-.0000001)underwaterBars++;
    maxDrawdownPct=Math.max(maxDrawdownPct,-dd);
    const stepReturnPct=i>0?percentChange(chosen.curve[i-1]!.equityUsd,c.equityUsd):0;
    if(i>0){
      returns.push(stepReturnPct);
      if(stepReturnPct>0)positiveCount++;
      worstStepPct=Math.min(worstStepPct,stepReturnPct);
      bestStepPct=Math.max(bestStepPct,stepReturnPct);
    }
    points.push({
      step:i,time:c.time,label:new Date(c.time).toISOString().slice(5,16).replace("T"," "),
      equityUsd:c.equityUsd,benchmarkUsd:h.equityUsd,
      drawdownPct:dd,benchmarkDrawdownPct:hd,
      excessPctPoints:100*(c.equityUsd-h.equityUsd)/state.capitalUsd,
      stepReturnPct,
    });
  }
  const edges=[-Infinity,-2,-1,-.25,.25,1,2,Infinity];
  const ranges=["< −2%","−2…−1%","−1…−0.25%","−0.25…0.25%","0.25…1%","1…2%","> 2%"];
  const histogram=edges.slice(0,-1).map((lower,i)=>({
    range:ranges[i]!,count:returns.filter(v=>v>=lower&&v<edges[i+1]!).length,
    lower,upper:edges[i+1]!,
  }));
  return {
    status:"HISTORICAL_SIMULATION_ONLY",sourceType:state.dataStatus,
    n:n-1,points,histogram,maxDrawdownPct,worstStepPct,bestStepPct,
    positiveStepSharePct:returns.length?100*positiveCount/returns.length:0,
    underwaterBars,excessEndPctPoints:points.at(-1)!.excessPctPoints,
  };
}
