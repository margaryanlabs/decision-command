// Q036F fixed archived BTC impulse research; no network or execution.
export function replay(window,start,end,inputs,btc){
 const D=86400000,F=D/3,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["candidate","followBTC","reverseAdmitted","ownMomentum","cash"],ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 function bars(b,s){ok(Array.isArray(b)&&b.length>0,"BAR_SCHEMA");const m=new Map();b.forEach((r,i)=>{ok(r[0]===b[0][0]+i*D&&r[0]%D===0&&r[6]===r[0]+D-1&&[1,2,3,4,5,7].every(k=>num(r[k])&&Number(r[k])>0)&&Number(r[2])>=Math.max(Number(r[1]),Number(r[3]),Number(r[4]))&&Number(r[3])<=Math.min(Number(r[1]),Number(r[4])),"BAR "+s);m.set(r[0],r);});return m;}
 const bm=bars(btc.klines,"BTC"),data=new Map();ok(btc.symbol==="BTCUSDT"&&inputs.length===3&&new Set(inputs.map(x=>x.symbol)).size===3,"UNIVERSE");
 for(const a of inputs){const s=a.symbol,b=Array.isArray(a.klines)?a.klines:a.klines.rows,f=Array.isArray(a.funding)?a.funding:a.funding.rows;ok(S.includes(s)&&(a.start??a.funding.request.startTime)===start&&(a.end??a.funding.request.endTime+1)===end,"WINDOW");
 const m=bars(b,s);ok(b.length===(end-b[0][0])/D&&b[0][0]<=start&&m.has(end-D),"BAR_COVERAGE");
 ok(f.length===(end-start)/F,"FUNDING_COUNT "+s);let last=-Infinity;const funding=f.map((x,i)=>{const nominal=start+i*F,t=x.fundingTime;ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(t)&&t>last&&Math.abs(t-nominal)<=60000&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING "+s+" "+i);last=t;return {t,nominal,rate:Number(x.fundingRate),mark:Number(x.markPrice)};});data.set(s,{m,funding});
 }
 const events=[];let reserved=0;const counts={days:0,reserved:0,noImpulse:0,impulses:0,admitted:0};
 function logret(m,t){const a=m.get(t-3*D),b=m.get(t-2*D);ok(a&&b,"SIGNAL_COVERAGE");return Math.log(Number(b[4]))-Math.log(Number(a[4]));}
 for(let t=start+8*D;t+3*D<end;t+=D){counts.days++;const impulse=logret(bm,t);if(t<reserved){counts.reserved++;continue;}if(Math.abs(impulse)<.03){counts.noImpulse++;continue;}counts.impulses++;const exit=t+3*D;reserved=exit;const side=Math.sign(impulse);
 for(const symbol of S){const a=data.get(symbol),response=logret(a.m,t),admitted=side*response<.5*Math.abs(impulse);if(admitted)counts.admitted++;const directions={candidate:admitted?side:0,followBTC:side,reverseAdmitted:admitted?-side:0,ownMomentum:Math.sign(response),cash:0},outcomes={};
 const entry=Number(a.m.get(t)[1]),x=Number(a.m.get(exit)[1]);for(const clock of ["actual","nominal"]){outcomes[clock]={};const f=a.funding.filter(f=>f[clock==="actual"?"t":"nominal"]>t&&f[clock==="actual"?"t":"nominal"]<=exit);for(const cost of [10,25]){outcomes[clock][cost]={};for(const p of P){const q=directions[p]/entry,gross=q*(x-entry)*10000,funding=-q*f.reduce((v,f)=>v+f.rate*f.mark,0)*10000,fee=Math.abs(q)*(entry+x)*cost,net=gross+funding-fee;ok([gross,funding,fee,net].every(Number.isFinite),"PNL");outcomes[clock][cost][p]={gross,funding,fee,net};}}}
 events.push({window,symbol,t,exit,impulse,response,admitted,directions,outcomes});}}
 ok(counts.days===counts.reserved+counts.noImpulse+counts.impulses&&events.length===3*counts.impulses,"COUNTS");return {window,start,end,counts,events};
}
export function summarize(events){
 const P=["candidate","followBTC","reverseAdmitted","ownMomentum","cash"],mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 const dates=[...new Set(events.map(e=>e.t))].sort((a,b)=>a-b);
 const groups=dates.map(t=>events.filter(e=>e.t===t));if(groups.some(g=>g.length!==3||new Set(g.map(e=>e.symbol)).size!==3))throw Error("GROUP_COVERAGE");if(dates.some((t,i)=>i&&t<dates[i-1]+3*86400000))throw Error("OVERLAP");
 return ["actual","nominal"].flatMap(clock=>[10,25].map(cost=>{const v=(e,p)=>e.outcomes[clock][cost][p],delta=(e,p)=>v(e,"candidate").net-v(e,p).net;
 const means=Object.fromEntries(P.map(p=>[p,Object.fromEntries(["gross","funding","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));
 const paired=Object.fromEntries(P.slice(1).map(p=>{const rank=groups.map((g,i)=>({i,x:g.reduce((s,e)=>s+delta(e,p),0)})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i);const drop=k=>{if(rank.length<k)return null;const ids=new Set(rank.slice(0,k).map(x=>x.i));return mean(groups.filter((_,i)=>!ids.has(i)).flatMap(g=>g.map(e=>delta(e,p))));};return [p,{delta:mean(events.map(e=>delta(e,p))),withoutTop1Group:drop(1),withoutTop3Groups:drop(3)}]}));
 return {clock,cost,n:events.length,active:events.filter(e=>e.admitted).length,groups:groups.length,activeGroups:groups.filter(g=>g.some(e=>e.admitted)).length,positive:events.filter(e=>v(e,"candidate").net>0).length,negative:events.filter(e=>v(e,"candidate").net<0).length,means,paired};}));
}
