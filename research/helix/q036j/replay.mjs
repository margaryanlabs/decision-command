// Q036J amended source precision; development only, never execution authority.
export function replay(raw,archive,window){
 const H=3600000,F=8*H,S=["BTCUSDT","ETHUSDT","SOLUSDT"],P=["candidate","continuation","priceReversal","cash"],ok=(v,m)=>{if(!v)throw Error(m)},num=v=>(typeof v==="number"||typeof v==="string"&&v.trim()!=="")&&Number.isFinite(Number(v));
 const start=archive.startTime,end=archive.endTime+1;ok(start===Date.UTC(2026,10,window===1?3:13)&&end===start+240*H,"WINDOW");ok(archive.inputs.length===3&&new Set(archive.inputs.map(a=>a.symbol)).size===3,"ARCHIVE");
 const rows=raw.records.filter(x=>x.window===window);ok(rows.length===3&&new Set(rows.map(x=>x.pair)).size===3,"BASIS_UNIVERSE");
 const events=[];
 for(const a of archive.inputs){
 const s=a.symbol,r=rows.find(x=>x.pair===s);ok(S.includes(s)&&r&&r.start===start&&r.end===end&&!r.error&&a.errors.length===0,"SOURCE");
 const b=r.result.structuredContent.result,k=a.klines,f=a.funding;ok(b.length===240&&k.length===240&&f.length===30,"COVERAGE");
 b.forEach((x,i)=>{const ip=Number(x.indexPrice),fp=Number(x.futuresPrice),rate=Number(x.basisRate),basis=Number(x.basis);ok(x.pair===s&&x.contractType==="PERPETUAL"&&x.timestamp===start+i*H&&[x.indexPrice,x.futuresPrice,x.basisRate,x.basis].every(num)&&ip>0&&fp>0&&typeof x.basisRate==="string"&&/^-?\d+(?:\.\d{1,4})?$/.test(x.basisRate)&&Math.abs(basis-(fp-ip))<=Math.max(.02,1e-6*ip)&&Math.abs(rate-(fp/ip-1))<=.0000500001,"BASIS "+s+" "+i);});
 k.forEach((x,i)=>{ok(Array.isArray(x)&&x.length===12&&x[0]===start+i*H&&x[6]===start+(i+1)*H-1&&[1,2,3,4,5,7].every(j=>num(x[j])&&Number(x[j])>0)&&Number(x[2])>=Math.max(Number(x[1]),Number(x[3]),Number(x[4]))&&Number(x[3])<=Math.min(Number(x[1]),Number(x[4])),"CANDLE");});
 f.forEach((x,i)=>{ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(x.fundingTime)&&Math.abs(x.fundingTime-(start+i*F))<=60000&&(!i||x.fundingTime>f[i-1].fundingTime)&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING");});
 for(let i=9;i+6<240;i+=8){
 const t=start+i*H,exit=t+6*H;ok(!f.some((x,j)=>x.fundingTime>t&&x.fundingTime<=exit||start+j*F>t&&start+j*F<=exit),"FUNDING_HOLD");
 const basis=Number(b[i-2].basisRate),impulse=Math.log(Number(k[i-3][4])/Number(k[i-6][1])),side=Math.abs(basis)>=.001?Math.sign(basis):0,dirs={candidate:-side,continuation:side,priceReversal:side?-Math.sign(impulse):0,cash:0},entry=Number(k[i][1]),out=Number(k[i+6][1]),outcomes={};
 for(const c of [10,25]){outcomes[c]={};for(const p of P){const q=dirs[p]/entry,gross=q*(out-entry)*10000,fee=Math.abs(q)*(entry+out)*c;outcomes[c][p]={gross,fee,net:gross-fee};}}
 events.push({window,symbol:s,t,exit,basis,impulse,dirs,outcomes});
 }}
 ok(events.length===87,"EVENTS");return events.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));
}
export function summarize(events){
 const P=["candidate","continuation","priceReversal","cash"],mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null,ts=[...new Set(events.map(e=>e.t))].sort((a,b)=>a-b),groups=ts.map(t=>events.filter(e=>e.t===t));if(groups.some(g=>g.length!==3||new Set(g.map(e=>e.symbol)).size!==3)||ts.some((t,i)=>i&&t<ts[i-1]+21600000))throw Error("GROUP");
 const active=events.filter(e=>e.dirs.candidate!==0);
 return [10,25].map(cost=>{const v=(e,p)=>e.outcomes[cost][p],delta=(e,p)=>v(e,"candidate").net-v(e,p).net;const means=Object.fromEntries(P.map(p=>[p,Object.fromEntries(["gross","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));
 const paired=Object.fromEntries(P.slice(1).map(p=>{const rank=groups.map((g,i)=>({i,x:g.reduce((s,e)=>s+delta(e,p),0)})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i),drop=n=>rank.length<n?null:mean(groups.filter((g,i)=>!rank.slice(0,n).some(x=>x.i===i)).flatMap(g=>g.map(e=>delta(e,p))));return [p,{delta:mean(events.map(e=>delta(e,p))),withoutTop1Group:drop(1),withoutTop3Groups:drop(3)}];}));
 return {cost,n:events.length,active:active.length,activeGroups:groups.filter(g=>g.some(e=>e.dirs.candidate!==0)).length,activeMean:mean(active.map(e=>v(e,"candidate").net)),positive:active.filter(e=>v(e,"candidate").net>0).length,negative:active.filter(e=>v(e,"candidate").net<0).length,zero:active.filter(e=>v(e,"candidate").net===0).length,means,paired,bySymbol:["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>{let es=events.filter(e=>e.symbol===symbol);return {symbol,n:es.length,active:es.filter(e=>e.dirs.candidate!==0).length,meanNet:mean(es.map(e=>v(e,"candidate").net))};})};
 });
}
