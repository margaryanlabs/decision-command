// Exploratory archived event attribution; no trading authority.
export function regimeAudit(context,archives){
 const D=86400000,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],avg=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
 if(context.symbol!=="BTCUSDT"||context.start!==Date.UTC(2023,10,29)||context.end!==Date.UTC(2026,10,1)||context.klines?.length!==1068)throw Error("CONTEXT_COVERAGE");
 const close=new Map();context.klines.forEach((r,i)=>{let t=context.start+i*D;if(r[0]!==t||r[6]!==t+D-1||![1,2,3,4].every(j=>typeof r[j]==="string"&&Number.isFinite(+r[j])&&+r[j]>0)||+r[2]<Math.max(+r[1],+r[3],+r[4])||+r[3]>Math.min(+r[1],+r[4]))throw Error("CONTEXT_BAR");close.set(t,+r[4]);});
 const windows=[],all=[];
 for(const {year,runs} of archives){if(runs.length!==6)throw Error("RUN_COUNT");for(const id of [...new Set(runs.map(r=>r.id))]){
 const group=runs.filter(r=>r.id===id);if(group.length!==3||!S.every(s=>group.filter(r=>r.symbol===s).length===1))throw Error("UNIVERSE");
 const details=group.map(r=>{const ops=r.ops.map(o=>{if(!Number.isSafeInteger(o.t)||o.t%D||o.exit!==o.t+3*D||!Number.isFinite(o.shock)||!o.shock||o.side!==-Math.sign(o.shock))throw Error("OP");const c=close.get(o.t-3*D),base=close.get(o.t-33*D);if(!(c>0&&base>0))throw Error("CAUSAL_COVERAGE");const btcReturn=c/base-1;const choice=Math.abs(btcReturn)<.05?"WAIT":Math.sign(btcReturn)===Math.sign(o.shock)?"continuation":"recovery";return {t:o.t,exit:o.exit,shock:o.shock,btcReturn,choice,latestContextOpen:o.t-3*D};});return {symbol:r.symbol,ops};});
 const selected=details.flatMap(r=>r.ops.map(o=>({...o,symbol:r.symbol,year,id})));all.push(...selected);
 for(const clock of ["t","n"])for(const bps of [10,25]){
 const sleeveResults=[];const events=[];
 for(let i=0;i<group.length;i++){const r=group[i],d=details[i],p=r.results.find(x=>x.clock===clock&&x.bps===bps&&x.method==="continuation"),q=r.results.find(x=>x.clock===clock&&x.bps===bps&&x.method==="recovery");if(!p||!q||p.events.length!==d.ops.length||q.events.length!==d.ops.length)throw Error("EVENT_COUNT");
 let ec=10000,er=10000,ea=10000;
 for(let j=0;j<d.ops.length;j++){const o=d.ops[j],a=p.events[j],b=q.events[j];for(const e of [a,b])if(e.t!==o.t||e.exit!==o.exit||![e.grossBps,e.fundingBps,e.costBps,e.netBps].every(Number.isFinite)||e.costBps<0||Math.abs(e.grossBps+e.fundingBps-e.costBps-e.netBps)>1e-7)throw Error("EVENT_ACCOUNTING");if(Math.abs(a.grossBps+b.grossBps)>1e-7||Math.abs(a.fundingBps+b.fundingBps)>1e-7)throw Error("SIDE_MATCH");
 ec*=1+.1*a.netBps/10000;er*=1+.1*b.netBps/10000;const net=o.choice==="WAIT"?null:o.choice==="continuation"?a.netBps:b.netBps;if(net!==null)ea*=1+.1*net/10000;events.push({...o,symbol:r.symbol,netBps:net,continuationBps:a.netBps,recoveryBps:b.netBps});}
 if(Math.abs((ec/10000-1)*100-p.netPct)>1e-7||Math.abs((er/10000-1)*100-q.netPct)>1e-7)throw Error("CONTROL_RECONCILIATION");
 sleeveResults.push({symbol:r.symbol,adaptivePct:(ea/10000-1)*100,continuationPct:p.netPct,recoveryPct:q.netPct});}
 const traded=events.filter(e=>e.netBps!==null),v=traded.map(e=>e.netBps).sort((a,b)=>b-a),adaptive=avg(sleeveResults.map(x=>x.adaptivePct)),continuation=avg(sleeveResults.map(x=>x.continuationPct)),recovery=avg(sleeveResults.map(x=>x.recoveryPct));
 windows.push({year,id,clock,bps,opportunities:events.length,traded:traded.length,wait:events.length-traded.length,continuationChosen:events.filter(e=>e.choice==="continuation").length,recoveryChosen:events.filter(e=>e.choice==="recovery").length,adaptivePct:adaptive,continuationPct:continuation,recoveryPct:recovery,meanTradedNetBps:avg(v),withoutTopBps:avg(v.slice(1)),beatsBoth:adaptive>Math.max(continuation,recovery),positive:adaptive>0,sleeveResults,events});
 }
 }}
 return {windows,totalOpportunities:all.length,distinctOpportunityKeys:new Set(all.map(o=>o.symbol+":"+o.t)).size};
}
