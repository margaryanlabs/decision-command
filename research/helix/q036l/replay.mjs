// Q036L development only; no network or orders.
export function replay(window,inputs){
 const H=3600000,D=24*H,F=8*H,S=["BTCUSDT","ETHUSDT","SOLUSDT"],P=["candidate","unfilteredWick","reverse","body","cash"],ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 const start=window===1?Date.UTC(2025,3,1):Date.UTC(2026,7,1),end=start+45*D;
 ok([1,2].includes(window)&&Array.isArray(inputs)&&inputs.length===3&&new Set(inputs.map(a=>a.symbol)).size===3,"WINDOW_UNIVERSE");
 const events=[];
 for(const a of inputs){const s=a.symbol,b=a.klines,f=a.funding;ok(S.includes(s)&&a.start===start&&a.end===end&&Array.isArray(b)&&b.length===1081&&Array.isArray(f)&&f.length===135,"COVERAGE "+s);
 const m=new Map();b.forEach((r,i)=>{const t=start-H+i*H;ok(Array.isArray(r)&&r.length===12&&r[0]===t&&r[6]===t+H-1&&[1,2,3,4,7].every(k=>num(r[k])&&Number(r[k])>0)&&Number(r[2])>=Math.max(Number(r[1]),Number(r[3]),Number(r[4]))&&Number(r[3])<=Math.min(Number(r[1]),Number(r[4])),"BAR "+s+" "+i);m.set(t,r);});
 const funding=f.map((x,i)=>{const nominal=start+i*F,t=x.fundingTime;ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(t)&&(!i||t>f[i-1].fundingTime)&&Math.abs(t-nominal)<=60000&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING "+s);return {t,nominal};});
 for(let t=start+7*D+H;t+6*H<end;t+=F){
 const exit=t+6*H,r=m.get(t-2*H),entry=m.get(t),out=m.get(exit),prior=Array.from({length:7},(_,i)=>m.get(t-2*H-(i+1)*D));ok(r&&entry&&out&&prior.every(Boolean),"FEATURE_COVERAGE");ok(!funding.some(x=>x.t>t&&x.t<=exit||x.nominal>t&&x.nominal<=exit),"FUNDING_HOLD");
 const [o,h,l,c]=r.slice(1,5).map(Number),range=h-l,wick=range===0?0:((Math.min(o,c)-l)-(h-Math.max(o,c)))/range,median=prior.map(x=>Number(x[7])).sort((a,b)=>a-b)[3],ratio=Number(r[7])/median;ok(Number.isFinite(ratio)&&Math.abs(wick)<=1+1e-12,"FEATURE");
 const unfilteredWick=Math.abs(wick)>=.5?Math.sign(wick):0,candidate=ratio>=1.5?unfilteredWick:0,dirs={candidate,unfilteredWick,reverse:-candidate,body:candidate?Math.sign(c-o):0,cash:0},e=Number(entry[1]),z=Number(out[1]),outcomes={};
 for(const cost of [10,25]){outcomes[cost]={};for(const p of P){const q=dirs[p]/e,gross=q*(z-e)*10000,fee=Math.abs(q)*(e+z)*cost,net=gross-fee;ok([gross,fee,net].every(Number.isFinite),"PNL");outcomes[cost][p]={gross,fee,net};}}
 events.push({window,symbol:s,t,exit,wick,ratio,dirs,outcomes});}}
 events.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));ok(events.length===342,"EVENT_COUNT");return events;
}
export function summarize(events){
 const P=["candidate","unfilteredWick","reverse","body","cash"],mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,ts=[...new Set(events.map(e=>e.t))].sort((a,b)=>a-b),groups=ts.map(t=>events.filter(e=>e.t===t));if(![342,684].includes(events.length)||groups.some(g=>g.length!==3||new Set(g.map(e=>e.symbol)).size!==3)||ts.some((t,i)=>i&&t<ts[i-1]+21600000))throw Error("GROUP");
 const active=events.filter(e=>e.dirs.candidate!==0);
 return [10,25].map(cost=>{const v=(e,p)=>e.outcomes[cost][p],delta=(e,p)=>v(e,"candidate").net-v(e,p).net;const means=Object.fromEntries(P.map(p=>[p,Object.fromEntries(["gross","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));
 const paired=Object.fromEntries(P.slice(1).map(p=>{const rank=groups.map((g,i)=>({i,x:g.reduce((s,e)=>s+delta(e,p),0)})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i),drop=n=>rank.length<n?null:mean(groups.filter((g,i)=>!rank.slice(0,n).some(x=>x.i===i)).flatMap(g=>g.map(e=>delta(e,p))));return [p,{delta:mean(events.map(e=>delta(e,p))),withoutTop3Groups:drop(3)}];}));
 return {cost,n:events.length,active:active.length,activeGroups:groups.filter(g=>g.some(e=>e.dirs.candidate!==0)).length,activeMean:mean(active.map(e=>v(e,"candidate").net)),positive:active.filter(e=>v(e,"candidate").net>0).length,negative:active.filter(e=>v(e,"candidate").net<0).length,means,paired,bySymbol:["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>{const a=events.filter(e=>e.symbol===symbol);return {symbol,n:a.length,active:a.filter(e=>e.dirs.candidate!==0).length,meanNet:mean(a.map(e=>v(e,"candidate").net))};})};});
}
