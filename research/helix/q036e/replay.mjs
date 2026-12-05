// Q036E archived research only; no market access or execution.
export function replay(window,start,end,inputs){
 const D=86400000,F=D/3,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["fundingReversal","reverse","momentum","cash"],ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x));
 ok(inputs.length===3&&new Set(inputs.map(x=>x.symbol)).size===3,"UNIVERSE");const data=new Map();
 for(const a of inputs){const s=a.symbol,b=Array.isArray(a.klines)?a.klines:a.klines.rows,f=Array.isArray(a.funding)?a.funding:a.funding.rows;ok(S.includes(s)&&(a.start??a.funding.request.startTime)===start&&(a.end??a.funding.request.endTime+1)===end,"WINDOW");
 const m=new Map();ok(b.length===(end-b[0][0])/D&&b[0][0]<=start-D,"BAR_COVERAGE");b.forEach((r,i)=>{ok(r[0]===b[0][0]+i*D&&r[6]===r[0]+D-1&&[1,2,3,4,5,7].every(k=>num(r[k])&&Number(r[k])>0)&&Number(r[2])>=Math.max(Number(r[1]),Number(r[3]),Number(r[4]))&&Number(r[3])<=Math.min(Number(r[1]),Number(r[4])),"BAR "+s);m.set(r[0],r);});
 ok(f.length===(end-start)/F,"FUNDING_COUNT "+s);let last=-Infinity;const funding=f.map((x,i)=>{const nominal=start+i*F,t=x.fundingTime;ok(x.symbol===s&&x.rateType==="Regular"&&Number.isSafeInteger(t)&&t>last&&Math.abs(t-nominal)<=60000&&num(x.fundingRate)&&num(x.markPrice)&&Number(x.markPrice)>0,"FUNDING "+s+" "+i);last=t;return {t,nominal,rate:Number(x.fundingRate),mark:Number(x.markPrice)};});data.set(s,{m,funding});
 }
 const events=[];
 for(let t=start+8*D;t+3*D<end;t+=7*D){const exit=t+3*D,features=S.map(symbol=>{const a=data.get(symbol),f=a.funding.filter(x=>x.nominal>=t-8*D&&x.nominal<t-D);ok(f.length===21&&f.every(x=>x.t<t-D),"SIGNAL_FUNDING");const b=a.m.get(t-9*D),c=a.m.get(t-2*D);ok(b&&c,"SIGNAL_PRICE");return {symbol,funding:f.reduce((s,x)=>s+x.rate,0),momentum:Number(c[4])/Number(b[4])-1};});
 function pair(k,reverse){const a=[...features].sort((a,b)=>a[k]-b[k]||a.symbol.localeCompare(b.symbol));if(a[0][k]===a[2][k])return {};return {[a[0].symbol]:reverse?1:-1,[a[2].symbol]:reverse?-1:1};}
 const directions={fundingReversal:pair("funding",true),reverse:pair("funding",false),momentum:pair("momentum",false),cash:{}},outcomes={};
 for(const clock of ["actual","nominal"]){outcomes[clock]={};for(const cost of [10,25]){outcomes[clock][cost]={};for(const p of P){let gross=0,funding=0,fee=0;for(const [s,d] of Object.entries(directions[p])){const a=data.get(s),entry=Number(a.m.get(t)[1]),x=Number(a.m.get(exit)[1]),q=.5*d/entry;gross+=q*(x-entry)*10000;funding-=q*a.funding.filter(f=>f[clock==="actual"?"t":"nominal"]>t&&f[clock==="actual"?"t":"nominal"]<=exit).reduce((v,f)=>v+f.rate*f.mark,0)*10000;fee+=Math.abs(q)*(entry+x)*cost;}const net=gross+funding-fee;ok([gross,funding,fee,net].every(Number.isFinite),"PNL");outcomes[clock][cost][p]={gross,funding,fee,net};}}}
 events.push({window,t,exit,features,directions,outcomes});}
 return {window,start,end,events};
}
export function summarize(events){
 const P=["fundingReversal","reverse","momentum","cash"],mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 return ["actual","nominal"].flatMap(clock=>[10,25].map(cost=>{const v=(e,p)=>e.outcomes[clock][cost][p],a=events.map(e=>v(e,"fundingReversal").net),rank=a.map((x,i)=>({x,i})).filter(x=>x.x>0).sort((a,b)=>b.x-a.x||a.i-b.i),drop=k=>{if(rank.length<k)return null;const ids=new Set(rank.slice(0,k).map(x=>x.i));return mean(a.filter((_,i)=>!ids.has(i)));};const means=Object.fromEntries(P.map(p=>[p, Object.fromEntries(["gross","funding","fee","net"].map(k=>[k,mean(events.map(e=>v(e,p)[k]))]))]));return {clock,cost,n:events.length,active:events.filter(e=>Object.keys(e.directions.fundingReversal).length===2).length,positive:a.filter(x=>x>0).length,negative:a.filter(x=>x<0).length,means,deltaReverse:mean(events.map(e=>v(e,"fundingReversal").net-v(e,"reverse").net)),deltaMomentum:mean(events.map(e=>v(e,"fundingReversal").net-v(e,"momentum").net)),withoutTop1:drop(1),withoutTop3:drop(3)};}));
}
