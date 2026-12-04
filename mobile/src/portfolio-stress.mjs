// Scenario attribution only. Not VaR, a probability estimate, or a market forecast.
import {allocationPositions} from './portfolio-allocation.mjs';
const shock=s=>typeof s==='string'&&s.length<=128&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(s.trim())&&Number.isFinite(Number(s))&&Number(s)>=-100;
const close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
export function portfolioStressView(rows,resolve,engine){
 if(typeof engine!=='function')return null;
 const positions=allocationPositions(rows,resolve);
 if(!positions||!rows.every(r=>shock(r.shockPct)))return null;
 const inputs=positions.map((p,i)=>({...p,shockPct:Number(rows[i].shockPct)}));
 const result=engine(inputs);if(!result)return null;
 function side(model,key){
  const capital=inputs.reduce((s,p)=>s+p[key],0);
  if(!model||capital<=0||!close(model.total,capital)||!Array.isArray(model.impact)||model.impact.length!==inputs.length||!close(model.stressedTotal,model.total+model.pnl)||!close(model.returnPct,100*(model.pnl/model.total)))return null;
  const entries=[];
  for(let i=0;i<inputs.length;i++){
   const p=inputs[i],impact=model.impact[i];
   if(!close(impact,p[key]*(p.shockPct/100)))return null;
   const stressed=p[key]+impact,contributionPct=100*(impact/model.total);
   if(!Number.isFinite(stressed)||!Number.isFinite(contributionPct))return null;
   entries.push({symbol:rows[i].symbol,shockPct:p.shockPct,impact,stressed,contributionPct});
  }
  const losses=entries.reduce((s,p)=>s+Math.min(0,p.impact),0),gains=entries.reduce((s,p)=>s+Math.max(0,p.impact),0);
  if(!close(losses+gains,model.pnl))return null;
  entries.sort((a,b)=>a.impact-b.impact||a.symbol.localeCompare(b.symbol));
  return {total:model.total,pnl:model.pnl,returnPct:model.returnPct,stressedTotal:model.stressedTotal,losses,gains,worst:entries.find(p=>p.impact<0)??null,entries};
 }
 const base=side(result.base,'baseUsd'),proposed=side(result.proposed,'proposedUsd');
 return {base,proposed,deltaReturnPp:base&&proposed&&Number.isFinite(proposed.returnPct-base.returnPct)?proposed.returnPct-base.returnPct:null};
}
