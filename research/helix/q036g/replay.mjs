// Q036G archived flow proxy research only. No network or execution.
export function replay(window,start,end,inputs){
 const H=3600000,D=24*H,F=8*H,S=["BTCUSDT","ETHUSDT","SOLUSDT"],P=["candidate","singleHour","reverseAdmitted","price","cash"];
 const ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 ok(end-start===45*D&&start%D===0&&inputs.length===3&&new Set(inputs.map(x=>x.symbol)).size===3,"UNIVERSE_WINDOW");
 const events=[];
 for(const a of inputs){const s=a.symbol,b=a.klines,f=a.funding;ok(S.includes(s)&&a.start===start&&a.end===end&&Array.isArray(b)&&b.length===1081&&Array.isArray(f)&&f.length===135,"COVERAGE "+s);
 const m=new Map();b.forEach((r,i)=>{const t=start-H+i*H;ok(Array.isArray(r)&&r.length===12&&r[0]===t&&r[6]===t+H-1&&[1,2,3,4,5,7].every(k=>num(r[k])&&Number(r[k])>0)&&num(r[10])&&Number(r[10])>=0&&Number(r[10])<=Number(r[7])&&Number(r[2])>=Math.max(Number(r[1]),Number(r[3]),Number(r[4]))&&Number(r[3])<=Math.min(Number(r[1]),Number(r[4])),"BAR "+s+" "+i);m.set(t,r);});
 let last=-Infinity;const funding=f.map((x,i)=>{const nominal=start+i*F,t=x.fundingTime;ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(t)&&t>last&&Math.abs(t-nominal)<=60000&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING "+s+" "+i);last=t;return {t,nominal};});
 for(let t=start+H;t+6*H<end;t+=8*H){if(t===start+H)continue;
 const exit=t+6*H,prev=m.get(t-3*H),recent=m.get(t-2*H),entry=m.get(t),out=m.get(exit);ok(prev&&recent&&entry&&out,"INPUT_COVERAGE");ok(!funding.some(x=>x.t>t&&x.t<=exit||x.nominal>t&&x.nominal<=exit),"FUNDING_IN_HOLD");
 const flow=r=>2*Number(r[10])/Number(r[7])-1,f0=flow(prev),f1=flow(recent),side=Math.sign(f1),single=Math.abs(f1)>=.1?side:0,candidate=single!==0&&Math.abs(f0)>=.1&&Math.sign(f0)===side?side:0;
 const dirs={candidate,singleHour:single,reverseAdmitted:-candidate,price:Math.sign(Number(recent[4])-Number(recent[1])),cash:0},o=Number(entry[1]),x=Number(out[1]),outcomes={};
 for(const cost of [10,25]){outcomes[cost]={};for(const p of P){const q=dirs[p]/o,gross=q*(x-o)*10000,fee=Math.abs(q)*(o+x)*cost,net=gross-fee;ok([gross,fee,net].every(Number.isFinite),"PNL");outcomes[cost][p]={gross,funding:0,fee,net};}}
 events.push({window,symbol:s,t,exit,f0,f1,dirs,outcomes});}
 }
 events.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));ok(events.length===402,"OPPORTUNITY_COUNT");return {window,start,end,events};
}
export function summarize(events){
 const P=["candidate","singleHour","reverseAdmitted","price","cash"],mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 const dates=[...new Set(events.map(e=>e.t))].sort((a,b)=>a-b),groups=dates.map(t=>events.filter(e=>e.t===t));if(groups.some(g=>g.length!==3||new Set(g.map(e=>e.symbol)).size!==3))throw Error("GROUP_COVERAGE");if(dates.some((t,i)=>i&&t<dates[i-1]+6*3600000))throw Error("OVERLAP");
 return [10,25].map(cost=>{const v=(e,p)=>e.outcomes[cost][p],delta=(e,p)=>v(e,"candidate").net-v(e,p).net;
 const means=Object.fromEntries(P.map(p=>[p,Object.fromEntries(["gross","funding","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));
 const paired=Object.fromEntries(P.slice(1).map(p=>{const rank=groups.map((g,i)=>({i,x:g.reduce((s,e)=>s+delta(e,p),0)})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i);const drop=k=>{if(rank.length<k)return null;const ids=new Set(rank.slice(0,k).map(x=>x.i));return mean(groups.filter((_,i)=>!ids.has(i)).flatMap(g=>g.map(e=>delta(e,p))));};return [p,{delta:mean(events.map(e=>delta(e,p))),withoutTop1Group:drop(1),withoutTop3Groups:drop(3)}]}));
 const active=events.filter(e=>e.dirs.candidate!==0);return {cost,n:events.length,active:active.length,groups:groups.length,activeGroups:groups.filter(g=>g.some(e=>e.dirs.candidate!==0)).length,positive:active.filter(e=>v(e,"candidate").net>0).length,negative:active.filter(e=>v(e,"candidate").net<0).length,zero:active.filter(e=>v(e,"candidate").net===0).length,activeMean:mean(active.map(e=>v(e,"candidate").net)),means,paired,bySymbol:["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>{const a=events.filter(e=>e.symbol===symbol);return {symbol,n:a.length,active:a.filter(e=>e.dirs.candidate!==0).length,meanNet:mean(a.map(e=>v(e,"candidate").net))};})};});
}
