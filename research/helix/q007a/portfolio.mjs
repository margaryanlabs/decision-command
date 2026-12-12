// Research-only: no execution authority, no atomic reservation or joint order simulation.
export function reservePortfolio(equity,existing,candidate,correlations){
 const fail=reason=>({status:"NO_TRADE",reason,liveAuthorized:false,paperAuthorized:false});
 const symbols=["BTCUSDT","ETHUSDT","SOLUSDT"];
 const valid=x=>x&&typeof x.id==="string"&&x.id.length>0&&symbols.includes(x.symbol)&&["LONG","SHORT"].includes(x.side)&&Number.isFinite(x.risk)&&x.risk>0&&Number.isFinite(x.gross)&&x.gross>0;
 if(!Number.isFinite(equity)||equity<=0||!Array.isArray(existing)||!existing.every(valid)||!valid(candidate))return fail("INVALID_INPUT");
 const all=[...existing,candidate];if(new Set(all.map(x=>x.id)).size!==all.length)return fail("DUPLICATE_RESERVATION");
 const sum=(xs,k)=>xs.reduce((s,x)=>s+x[k],0),risk=sum(all,"risk"),gross=sum(all,"gross");
 if(risk>equity*.005)return fail("PORTFOLIO_RISK_LIMIT");
 if(gross>equity*.5)return fail("PORTFOLIO_GROSS_LIMIT");
 for(const s of symbols){const xs=all.filter(x=>x.symbol===s);if(sum(xs,"risk")>equity*.0025||sum(xs,"gross")>equity*.25)return fail("ASSET_LIMIT");}
 const linked=(a,b)=>{if(a.symbol===b.symbol)return a.side===b.side;const k=[a.symbol,b.symbol].sort().join(":");const c=correlations?.[k];if(!Number.isFinite(c)||Math.abs(c)>1)throw Error("UNKNOWN_CORRELATION");return c*(a.side===b.side?1:-1)>=.7;};
 try{for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)linked(all[i],all[j]);
 // Connected components conservatively aggregate indirect correlation clusters.
 const seen=new Set();for(let i=0;i<all.length;i++){if(seen.has(i))continue;const queue=[i],cluster=[];seen.add(i);for(let j=0;j<queue.length;j++){const a=queue[j];cluster.push(all[a]);for(let b=0;b<all.length;b++)if(!seen.has(b)&&linked(all[a],all[b])){seen.add(b);queue.push(b);}}if(cluster.length>1&&sum(cluster,"risk")>equity*.003)return fail("CORRELATED_CLUSTER_LIMIT");}}catch(e){return fail("UNKNOWN_CORRELATION");}
 return {status:"RESEARCH_CANDIDATE",risk,gross,remainingRisk:equity*.005-risk,remainingGross:equity*.5-gross,liveAuthorized:false,paperAuthorized:false};
}
export function allocate(history){
 const n=60,zero={weights:[0,0,0],correlations:null,vols:null,reason:"INSUFFICIENT_OR_INVALID_HISTORY"};
 if(!Array.isArray(history)||history.length!==3||history.some(a=>!Array.isArray(a)||a.length!==n||a.some(v=>!Number.isFinite(v))))return zero;
 const means=history.map(a=>a.reduce((s,v)=>s+v,0)/n), centered=history.map((a,i)=>a.map(v=>v-means[i]));
 const sums=centered.map(a=>a.reduce((s,v)=>s+v*v,0));if(sums.some(x=>!Number.isFinite(x)||x<=0))return zero;
 const vols=sums.map(x=>Math.sqrt(x/(n-1)*2190));
 const corr=(i,j)=>Math.max(-1,Math.min(1,centered[i].reduce((s,v,k)=>s+v*centered[j][k],0)/Math.sqrt(sums[i]*sums[j])));
 const correlations=[corr(0,1),corr(0,2),corr(1,2)];if(![...vols,...correlations].every(Number.isFinite))return zero;
 const inverse=vols.map(v=>1/v),total=inverse.reduce((s,v)=>s+v,0);
 let w=inverse.map(v=>Math.min(.45,v/total));
 // Conservative perfect-positive-correlation volatility bound before haircut.
 const bound=w.reduce((s,v,i)=>s+v*vols[i],0),scale=Math.min(1,.30/bound);w=w.map(v=>v*scale);
 const haircut=[false,false,false];[[0,1],[0,2],[1,2]].forEach(([i,j],k)=>{if(correlations[k]>.70){haircut[i]=true;haircut[j]=true;}});w=w.map((v,i)=>v*(haircut[i]?.75:1));
 return {weights:w,correlations,vols,reason:"RESEARCH_ALLOCATION"};
}
export function replay(bars,curves,mode){
 if(!["static","dynamic","cash"].includes(mode)||!Array.isArray(bars)||bars.length!==3||!Array.isArray(curves)||curves.length!==3)throw Error("Invalid replay inputs");
 const n=bars[0].length;if(!n||bars.some(a=>a.length!==n)||curves.some(a=>a.length!==n||a.some(x=>!Number.isFinite(x)||x<=0)))throw Error("Invalid replay lengths or equity");
 for(let i=0;i<n;i++)for(let j=0;j<3;j++){const b=bars[j][i];if(!Number.isSafeInteger(b.t)||b.t!==bars[0][i].t||(i&&b.t-bars[j][i-1].t!==14400000)||!Number.isFinite(b.close)||b.close<=0)throw Error("Unsynchronized data");}
 let equity=10000,peak=equity,dd=0,totalWeight=0,correlationSum=[0,0,0],corrN=0,weightSum=[0,0,0],maxWeight=0,allocatedBars=0,history=[];
 const market=bars.map(a=>a.map((b,i)=>i?Math.log(b.close/a[i-1].close):null));
 for(let i=0;i<n;i++){
 let w=[0,0,0];
 if(mode==="static")w=[1/3,1/3,1/3];
 if(mode==="dynamic"&&i>=61){const a=allocate(market.map(r=>r.slice(i-60,i)));w=a.weights;if(a.correlations){a.correlations.forEach((v,k)=>correlationSum[k]+=v);corrN++;}}
 const total=w.reduce((s,v)=>s+v,0);if(total>1+1e-12||w.some(v=>!Number.isFinite(v)||v<0))throw Error("Invalid allocation");
 const ret=w.reduce((s,v,k)=>s+v*(curves[k][i]/(i?curves[k][i-1]:10000)-1),0);
 equity*=1+ret;if(!Number.isFinite(equity)||equity<=0)throw Error("Invalid equity");peak=Math.max(peak,equity);dd=Math.max(dd,1-equity/peak);
 totalWeight+=total;w.forEach((v,k)=>weightSum[k]+=v);maxWeight=Math.max(maxWeight,total);if(total>0)allocatedBars++;
 history.push(equity);
 }
 const round=v=>Number(v.toFixed(6));return {mode,bars:n,netReturnPct:round((equity/10000-1)*100),maxCloseDrawdownPct:round(dd*100),meanAllocatedPct:round(totalWeight/n*100),meanCashPct:round((1-totalWeight/n)*100),meanSleevePct:weightSum.map(x=>round(x/n*100)),maxAllocatedPct:round(maxWeight*100),allocatedBars,meanMarketCorrelation:corrN?correlationSum.map(x=>round(x/corrN)):null,history,liveAuthorized:false,paperAuthorized:false};
}
