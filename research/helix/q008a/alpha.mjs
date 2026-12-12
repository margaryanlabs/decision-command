// Q008A research only, no order authority.
export function targets(bars,events,i,method,t){
 const zero=()=>[0,0,0];if(method==="cash"||i<73)return zero();
 const close=bars.map(a=>a.slice(i-73,i).map(x=>x.close));
 if(close.some(a=>a.length!==73||a.some(x=>!Number.isFinite(x)||x<=0)))return zero();
 const ret=(a,n)=>a.at(-1)/a.at(-1-n)-1;
 const pair=(scores,threshold,reverse=false)=>{if(scores.some(x=>!Number.isFinite(x)))return zero();const rank=[0,1,2].sort((a,b)=>scores[a]-scores[b]||a-b);if(scores[rank[2]]-scores[rank[0]]<threshold)return zero();const w=zero();w[rank[0]]=reverse?.125:-.125;w[rank[2]]=reverse?-.125:.125;return w;};
 if(method==="crossMomentum"||method==="relativeReversal")return pair(close.map(a=>ret(a,42)),.04,method==="relativeReversal");
 if(method==="fundingDispersion"){const scores=events.map(a=>{const z=a.filter(x=>x.t<t).slice(-9);return z.length===9?z.reduce((s,x)=>s+x.rate,0)/9:NaN;});return pair(scores,.0002,true);}
 const sd=a=>{const m=a.reduce((s,v)=>s+v,0)/a.length;return Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/(a.length-1));};
 const signals=close.map(a=>{if(method==="compression"){const r=a.slice(1).map((x,j)=>Math.log(x/a[j])),recent=sd(r.slice(-12)),past=sd(r.slice(-72,-12)),prev=a.slice(-13,-1);if(!(past>0&&recent<=.7*past))return 0;return a.at(-1)>Math.max(...prev)?1:a.at(-1)<Math.min(...prev)?-1:0;}
 if(method==="adaptiveTrend"){const tail=a.slice(-21),path=tail.slice(1).reduce((s,v,j)=>s+Math.abs(v-tail[j]),0),eff=path?Math.abs(tail.at(-1)-tail[0])/path:0,d=Math.sign(ret(a,60));return eff>=.35&&d===Math.sign(ret(a,20))?d:0;}return 0;});
 const n=signals.filter(Boolean).length;return n?signals.map(s=>s*.25/n):zero();
}
export function simulateAlpha(bars,events,method,bps){
 if(!["crossMomentum","relativeReversal","fundingDispersion","compression","adaptiveTrend","cash"].includes(method)||![10,25].includes(bps)||bars.length!==3||events.length!==3)throw Error("Invalid simulation inputs");
 const n=bars[0].length,H4=14400000;if(!n||bars.some(a=>a.length!==n))throw Error("Invalid length");
 for(let j=0;j<3;j++){for(let i=0;i<n;i++){const b=bars[j][i];if(b.t!==bars[0][i].t||!Number.isSafeInteger(b.t)||b.t%H4!==0||(i&&b.t-bars[j][i-1].t!==H4)||![b.open,b.close].every(x=>Number.isFinite(x)&&x>0))throw Error("Unsynchronized price history");}if(events[j].some((e,i)=>!Number.isSafeInteger(e.t)||e.t<bars[0][0].t||e.t>=bars[0].at(-1).t+H4||(i&&e.t<=events[j][i-1].t)||!Number.isFinite(e.rate)||!Number.isFinite(e.mark)||e.mark<=0))throw Error("Invalid funding");}
 let qty=[0,0,0],ptr=[0,0,0],eq=10000,peak=10000,dd=0,fees=0,funding=0,turnover=0,decisions=0,active=0,maxTargetGross=0,curve=[],prior=bars.map(a=>a[0].open);
 function settle(j,t){while(ptr[j]<events[j].length&&events[j][ptr[j]].t<=t){const e=events[j][ptr[j]++],d=-qty[j]*e.mark*e.rate;eq+=d;funding+=d;}}
 for(let i=0;i<n;i++){const t=bars[0][i].t,open=bars.map(a=>a[i].open),close=bars.map(a=>a[i].close),priorEquity=eq;
 for(let j=0;j<3;j++){eq+=qty[j]*(open[j]-prior[j]);settle(j,t);}
 if(i%6===0&&i>=73){decisions++;const w=targets(bars,events,i,method,t),gross=w.reduce((s,x)=>s+Math.abs(x),0);if(gross>.2500000001||w.some(x=>!Number.isFinite(x)))throw Error("Target gross breach");maxTargetGross=Math.max(maxTargetGross,gross);if(gross>0)active++;
 const next=w.map((x,j)=>x*Math.max(0,Math.min(eq,priorEquity))/open[j]);for(let j=0;j<3;j++){const tr=Math.abs(next[j]-qty[j])*open[j],fee=tr*bps/10000;turnover+=tr;fees+=fee;eq-=fee;}qty=next;}
 for(let j=0;j<3;j++){eq+=qty[j]*(close[j]-open[j]);settle(j,t+H4-1);}
 if(i===n-1){for(let j=0;j<3;j++){const tr=Math.abs(qty[j])*close[j],fee=tr*bps/10000;turnover+=tr;fees+=fee;eq-=fee;qty[j]=0;}}
 if(!Number.isFinite(eq)||eq<=0)throw Error("Insolvent or invalid research equity");
 peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);curve.push(eq);prior=close;
 }
 const round=x=>Number(x.toFixed(6));return {method,netReturnPct:round((eq/10000-1)*100),maxCloseDrawdownPct:round(dd*100),feesUsd:round(fees),fundingNetUsd:round(funding),turnoverUsd:round(turnover),decisions,nonzeroDecisions:active,maxTargetGrossPct:round(maxTargetGross*100),curve,liveAuthorized:false,paperAuthorized:false};
}
export function runAlpha(data){const bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)],methods=["cash","crossMomentum","relativeReversal","fundingDispersion","compression","adaptiveTrend"];const windows=bounds.slice(0,-1).map((s,i)=>({name:["research","validation","finalDiagnostic"][i],start:s,endExclusive:bounds[i+1],costs:[10,25].map(bps=>({bpsPerSide:bps,methods:Object.fromEntries(methods.map(m=>[m,simulateAlpha(data.map(d=>d.bars.filter(b=>b.t>=s&&b.t<bounds[i+1])),data.map(d=>d.events.filter(e=>e.t>=s&&e.t<bounds[i+1])),m,bps)]))}))}));const registry=methods.slice(1).map(method=>{const reasons=[];for(const w of windows)for(const c of w.costs){const r=c.methods[method];if(r.netReturnPct<=0)reasons.push(w.name+":"+c.bpsPerSide+":NONPOSITIVE_NET");if(r.nonzeroDecisions<30)reasons.push(w.name+":"+c.bpsPerSide+":INSUFFICIENT_DECISIONS");}return {method,diagnosticGatePassed:!reasons.length,reasons,decision:"RESEARCH_ONLY_NO_PROMOTION"};});return {windows,registry};}
