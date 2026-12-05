// Scenario attribution only. Not VaR, a probability estimate, or a market forecast.
import {allocationPositions} from './portfolio-allocation.mjs';
const shock=s=>typeof s==='string'&&s.length<=128&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim())&&Number.isFinite(Number(s))&&Number(s)>=-100;
// The shared engine uses the same ordered IEEE-754 arithmetic. No absolute
// tolerance may turn a nonzero loss into zero or admit a fabricated receipt.
const equal=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a===b;
export function portfolioStressView(rows,resolve,engine){
 if(typeof engine!=='function')return null;
 const positions=allocationPositions(rows,resolve);
 if(!positions||!rows.every(r=>shock(r.shockPct)))return null;
 const inputs=positions.map((p,i)=>({...p,shockPct:Number(rows[i].shockPct)}));
 const result=engine(inputs);if(!result)return null;
 function side(model,key){
  const capital=inputs.reduce((s,p)=>s+p[key],0);
  if(!model||capital<=0||!equal(model.total,capital)||!Array.isArray(model.impact)||model.impact.length!==inputs.length||!equal(model.stressedTotal,model.total+model.pnl)||!equal(model.returnPct,model.pnl/model.total*100))return null;
  const entries=[];
  for(let i=0;i<inputs.length;i++){
   const p=inputs[i],impact=model.impact[i];
   if(!equal(impact,p[key]*(p.shockPct/100)))return null;
   const stressed=p[key]+impact,contributionPct=100*(impact/model.total);
   if(!Number.isFinite(stressed)||!Number.isFinite(contributionPct))return null;
   entries.push({symbol:rows[i].symbol,shockPct:p.shockPct,impact,stressed,contributionPct});
  }
  const losses=entries.reduce((s,p)=>s+Math.min(0,p.impact),0),gains=entries.reduce((s,p)=>s+Math.max(0,p.impact),0);
  if(!equal(model.pnl,entries.reduce((s,p)=>s+p.impact,0))||!Number.isFinite(losses)||!Number.isFinite(gains))return null;
  // Grouping positive/negative impacts changes summation order; allow only
  // a scale-relative floating-point rounding bound for this derived display.
  const grossTolerance=Number.EPSILON*entries.length*2*Math.max(Math.abs(losses),Math.abs(gains));
  if(Math.abs(losses+gains-model.pnl)>grossTolerance)return null;
  entries.sort((a,b)=>a.impact-b.impact||a.symbol.localeCompare(b.symbol));
  return {total:model.total,pnl:model.pnl,returnPct:model.returnPct,stressedTotal:model.stressedTotal,losses,gains,worst:entries.find(p=>p.impact<0)??null,entries};
 }
 const base=side(result.base,'baseUsd'),proposed=side(result.proposed,'proposedUsd');
 return {base,proposed,deltaReturnPp:base&&proposed&&Number.isFinite(proposed.returnPct-base.returnPct)?proposed.returnPct-base.returnPct:null};
}
