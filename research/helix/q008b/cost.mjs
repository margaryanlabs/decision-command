// Q008B offline research; no trade authority. Daily guard, not continuous risk or execution model.
import {targets} from "../q008a/alpha.mjs";
export function turnoverGuard(qty,next,open,priorEquity,currentEquity,enabled=true){
 if(![qty,next,open].every(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite))||open.some(x=>x<=0)||!Number.isFinite(priorEquity)||!Number.isFinite(currentEquity)||Math.min(priorEquity,currentEquity)<=0)return {action:"INVALID",reason:"INVALID_INPUT"};
 const gross=qty.reduce((s,v,j)=>s+Math.abs(v*open[j]),0),change=qty.reduce((s,v,j)=>s+Math.abs((next[j]-v)*open[j]),0),cap=Math.min(priorEquity,currentEquity)*.25;
 if(!enabled)return {action:"EXECUTE",reason:"BASELINE",change};
 if(gross>cap+1e-9)return {action:"EXECUTE",reason:"GROSS_REDUCTION",change};
 if(qty.some((v,j)=>Math.sign(v)!==Math.sign(next[j])))return {action:"EXECUTE",reason:"SIGN_CHANGE",change};
 if(!next.some(v=>v!==0))return {action:"EXECUTE",reason:"FLAT",change};
 if(change<=priorEquity*.025)return {action:"SKIP",reason:"SMALL_SAME_SIGN_ADJUSTMENT",change};
 return {action:"EXECUTE",reason:"MATERIAL_ADJUSTMENT",change};
}
export function simulateCostAware(bars,events,method,bps,enabled=true){
 if(!["crossMomentum","relativeReversal","fundingDispersion","compression","adaptiveTrend","cash"].includes(method)||![10,25].includes(bps)||bars.length!==3||events.length!==3)throw Error("Invalid simulation inputs");
 const n=bars[0].length,H4=14400000;if(!n||bars.some(a=>a.length!==n))throw Error("Invalid length");
 for(let j=0;j<3;j++){for(let i=0;i<n;i++){const b=bars[j][i];if(b.t!==bars[0][i].t||!Number.isSafeInteger(b.t)||b.t%H4!==0||(i&&b.t-bars[j][i-1].t!==H4)||![b.open,b.close].every(x=>Number.isFinite(x)&&x>0))throw Error("Unsynchronized price history");}if(events[j].some((e,i)=>!Number.isSafeInteger(e.t)||e.t<bars[0][0].t||e.t>=bars[0].at(-1).t+H4||(i&&e.t<=events[j][i-1].t)||!Number.isFinite(e.rate)||!Number.isFinite(e.mark)||e.mark<=0))throw Error("Invalid funding");}
 let planned=0,executed=0,skipped=0,guardReasons={};let qty=[0,0,0],ptr=[0,0,0],eq=10000,peak=10000,dd=0,fees=0,funding=0,turnover=0,decisions=0,active=0,maxTargetGross=0,curve=[],prior=bars.map(a=>a[0].open);
 function settle(j,t){while(ptr[j]<events[j].length&&events[j][ptr[j]].t<=t){const e=events[j][ptr[j]++],d=-qty[j]*e.mark*e.rate;eq+=d;funding+=d;}}
 for(let i=0;i<n;i++){const t=bars[0][i].t,open=bars.map(a=>a[i].open),close=bars.map(a=>a[i].close),priorEquity=eq;
 for(let j=0;j<3;j++){eq+=qty[j]*(open[j]-prior[j]);settle(j,t);}
 if(i%6===0&&i>=73){decisions++;const w=targets(bars,events,i,method,t),gross=w.reduce((s,x)=>s+Math.abs(x),0);if(gross>.2500000001||w.some(x=>!Number.isFinite(x)))throw Error("Target gross breach");maxTargetGross=Math.max(maxTargetGross,gross);if(gross>0)active++;
 const next=w.map((x,j)=>x*Math.max(0,Math.min(eq,priorEquity))/open[j]);planned++;const gate=turnoverGuard(qty,next,open,priorEquity,eq,enabled);if(gate.action==='INVALID')throw Error(gate.reason);guardReasons[gate.reason]=(guardReasons[gate.reason]??0)+1;if(gate.action==='SKIP'){skipped++;}else{executed++;for(let j=0;j<3;j++){const tr=Math.abs(next[j]-qty[j])*open[j],fee=tr*bps/10000;turnover+=tr;fees+=fee;eq-=fee;}qty=next;}}
 for(let j=0;j<3;j++){eq+=qty[j]*(close[j]-open[j]);settle(j,t+H4-1);}
 if(i===n-1){for(let j=0;j<3;j++){const tr=Math.abs(qty[j])*close[j],fee=tr*bps/10000;turnover+=tr;fees+=fee;eq-=fee;qty[j]=0;}}
 if(!Number.isFinite(eq)||eq<=0)throw Error("Insolvent or invalid research equity");
 peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);curve.push(eq);prior=close;
 }
 const round=x=>Number(x.toFixed(6));return {method,netReturnPct:round((eq/10000-1)*100),maxCloseDrawdownPct:round(dd*100),feesUsd:round(fees),fundingNetUsd:round(funding),turnoverUsd:round(turnover),decisions,nonzeroDecisions:active,maxTargetGrossPct:round(maxTargetGross*100),planned,executed,skipped,guardReasons,breakEvenBps:turnover>0?round((eq-10000+fees)/turnover*10000):null,curve,liveAuthorized:false,paperAuthorized:false};
}
