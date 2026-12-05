// Development only. No network or orders.
export function replay(window,archive,bybit){
 const H=3600000,F=8*H,S=["BTCUSDT","ETHUSDT","SOLUSDT"],P=["candidate","reverse","bybitDirection","binanceDirection","cash"],ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 const start=Date.UTC(2026,10,window===1?3:13),end=start+240*H;
 ok([1,2].includes(window)&&archive.startTime===start&&archive.endTime===end-1,"WINDOW");
 ok(Array.isArray(archive.inputs)&&archive.inputs.length===3&&new Set(archive.inputs.map(a=>a.symbol)).size===3&&Array.isArray(bybit)&&bybit.length===3&&new Set(bybit.map(a=>a.symbol)).size===3,"UNIVERSE");
 const events=[];
 const validOHLC=(o,h,l,c)=>[o,h,l,c].every(x=>num(x)&&Number(x)>0)&&Number(h)>=Math.max(Number(o),Number(l),Number(c))&&Number(l)<=Math.min(Number(o),Number(c));
 for(const s of S){
  const a=archive.inputs.find(x=>x.symbol===s),resp=bybit.find(x=>x.symbol===s)?.response;
  ok(a&&Array.isArray(a.errors)&&a.errors.length===0&&resp?.retCode===0&&resp.result?.category==="linear"&&resp.result.symbol===s,"SOURCE "+s);
  const k=a.klines,f=a.funding,b=resp.result.list;
  ok(Array.isArray(k)&&k.length===240&&Array.isArray(f)&&f.length===30&&Array.isArray(b)&&b.length===240,"COVERAGE "+s);
  k.forEach((r,i)=>ok(Array.isArray(r)&&r.length===12&&r[0]===start+i*H&&r[6]===start+(i+1)*H-1&&validOHLC(...r.slice(1,5)),"BINANCE_BAR "+s+" "+i));
  b.forEach((r,i)=>ok(Array.isArray(r)&&r.length===7&&typeof r[0]==="string"&&Number(r[0])===start+(239-i)*H&&validOHLC(...r.slice(1,5))&&[r[5],r[6]].every(x=>num(x)&&Number(x)>=0),"BYBIT_BAR "+s+" "+i));
  f.forEach((x,i)=>ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(x.fundingTime)&&Math.abs(x.fundingTime-(start+i*F))<=60000&&(!i||x.fundingTime>f[i-1].fundingTime)&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING "+s+" "+i));
  const y=b.slice().reverse();
  for(let i=9;i+6<240;i+=8){
   const t=start+i*H,exit=t+6*H;ok(!f.some((x,j)=>x.fundingTime>t&&x.fundingTime<=exit||start+j*F>t&&start+j*F<=exit),"FUNDING_HOLD");
   const br=Math.log(Number(k[i-3][4])/Number(k[i-6][1])),yr=Math.log(Number(y[i-3][4])/Number(y[i-6][1])),gap=yr-br,d=Math.abs(gap)>=.001?Math.sign(gap):0,dirs={candidate:d,reverse:-d,bybitDirection:d?Math.sign(yr):0,binanceDirection:d?Math.sign(br):0,cash:0},entry=Number(k[i][1]),out=Number(k[i+6][1]),outcomes={};
   for(const cost of [10,25]){outcomes[cost]={};for(const p of P){const q=dirs[p]/entry,gross=q*(out-entry)*10000,fee=Math.abs(q)*(entry+out)*cost,net=gross-fee;ok([gross,fee,net].every(Number.isFinite),"PNL");outcomes[cost][p]={gross,fee,net};}}
   events.push({window,symbol:s,t,exit,br,yr,gap,dirs,outcomes});
  }
 }
 ok(events.length===87,"EVENT_COUNT");return events.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));
}
export function summarize(events){
 const P=["candidate","reverse","bybitDirection","binanceDirection","cash"],mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,ts=[...new Set(events.map(e=>e.t))].sort((a,b)=>a-b),groups=ts.map(t=>events.filter(e=>e.t===t));if(![87,174].includes(events.length)||groups.some(g=>g.length!==3||new Set(g.map(e=>e.symbol)).size!==3)||ts.some((t,i)=>i&&t<ts[i-1]+21600000))throw Error("GROUP");
 const active=events.filter(e=>e.dirs.candidate!==0);
 return [10,25].map(cost=>{const v=(e,p)=>e.outcomes[cost][p],delta=(e,p)=>v(e,"candidate").net-v(e,p).net;const means=Object.fromEntries(P.map(p=>[p,Object.fromEntries(["gross","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));
 const paired=Object.fromEntries(P.slice(1).map(p=>{const rank=groups.map((g,i)=>({i,x:g.reduce((s,e)=>s+delta(e,p),0)})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i),drop=n=>rank.length<n?null:mean(groups.filter((g,i)=>!rank.slice(0,n).some(x=>x.i===i)).flatMap(g=>g.map(e=>delta(e,p))));return [p,{delta:mean(events.map(e=>delta(e,p))),withoutTop3Groups:drop(3)}];}));
 return {cost,n:events.length,active:active.length,activeGroups:groups.filter(g=>g.some(e=>e.dirs.candidate!==0)).length,activeMean:mean(active.map(e=>v(e,"candidate").net)),means,paired,bySymbol:["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>{const a=events.filter(e=>e.symbol===symbol);return {symbol,n:a.length,active:a.filter(e=>e.dirs.candidate!==0).length,meanNet:mean(a.map(e=>v(e,"candidate").net))};})};
 });
}
export function admission(a,b){const w=[summarize(a),summarize(b)],pooled=summarize([...a,...b]);return pooled.map((x,i)=>({cost:x.cost,total:x.active>=40,groups:x.activeGroups>=25,eachWindow:w.every(q=>q[i].active>=15&&q[i].means.candidate.net>0&&Object.values(q[i].paired).every(p=>p.delta>0)),robustCash:x.paired.cash.withoutTop3Groups!==null&&x.paired.cash.withoutTop3Groups>0,robustBinance:x.paired.binanceDirection.withoutTop3Groups!==null&&x.paired.binanceDirection.withoutTop3Groups>0}));}
