// Q020B fixed cross-sectional research only.
export function relative(data,start,end){
 const H=3600000,D=24*H,F=8*H,W=start-D,I=10000,S=["XRPUSDT","ADAUSDT","LTCUSDT","DOTUSDT"];
 if(start%D||end-start!==45*D||!Array.isArray(data)||data.length!==S.length)throw Error("WINDOW");
 const dec=x=>typeof x==="string"&&/^\d+(\.\d+)?$/.test(x)&&Number.isFinite(+x);
 const books=S.map(symbol=>{const x=data.find(d=>d.symbol===symbol);if(!x||x.start!==start||x.end!==end||x.klines.length!==(end-W)/H||x.funding.length!==(end-start)/F)throw Error("COUNT:"+symbol);
 const b=x.klines.map((r,i)=>{const t=W+i*H;if(r[0]!==t||r[6]!==t+H-1||![1,2,3,4].every(k=>dec(r[k])))throw Error("BAR:"+symbol);const [o,h,l,c]=r.slice(1,5).map(Number);if(!(l>0&&h>=Math.max(o,c,l)&&l<=Math.min(o,c)))throw Error("OHLC:"+symbol);return {o,c};});
 x.funding.forEach((r,i)=>{if(r.symbol!==symbol||!Number.isSafeInteger(r.fundingTime)||Math.abs(r.fundingTime-start-i*F)>60000||(i&&r.fundingTime<=x.funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(+r.fundingRate)||!dec(r.markPrice)||+r.markPrice<=0)throw Error("FUNDING:"+symbol);});return {symbol,b,f:x.funding};});
 const ops=[];
 for(let t=start+H;t<end;t+=F){const i=(t-W)/H,k=i+6;if(k>=books[0].b.length)throw Error("EXIT");if(books.some(x=>x.f.some(r=>r.fundingTime>=t&&r.fundingTime<=t+6*H)))throw Error("FUNDING_IN_HOLD");
 const ranks=books.map((x,j)=>({j,symbol:x.symbol,ret:(x.b[i-2].c/x.b[i-25].o-1)*10000})).sort((a,b)=>b.ret-a.ret||a.symbol.localeCompare(b.symbol));const spread=ranks[0].ret-ranks.at(-1).ret;ops.push({t,exit:t+6*H,i,k,long:ranks[0].j,short:ranks.at(-1).j,spread,qualified:spread>=100});}
 const results=[];
 for(const bps of [10,25])for(const method of ["filtered","unfiltered","reverse"]){let eq=I,peak=I,dd=0,gross=0,cost=0;const events=[];const mark=x=>{if(!Number.isFinite(x)||x<=0)throw Error("EQUITY");peak=Math.max(peak,x);dd=Math.max(dd,1-x/peak);};
 for(const p of ops){if(method!=="unfiltered"&&!p.qualified)continue;const l=books[method==="reverse"?p.short:p.long],s=books[method==="reverse"?p.long:p.short],n=eq*.05,ql=n/l.b[p.i].o,qs=-n/s.b[p.i].o,entry=2*n*bps/10000,exit=(ql*l.b[p.k].o-qs*s.b[p.k].o)*bps/10000,g=ql*(l.b[p.k].o-l.b[p.i].o)+qs*(s.b[p.k].o-s.b[p.i].o),net=g-entry-exit;mark(eq-entry);for(let j=p.i;j<p.k;j++)mark(eq-entry+ql*(l.b[j].c-l.b[p.i].o)+qs*(s.b[j].c-s.b[p.i].o));eq+=net;mark(eq);gross+=g;cost+=entry+exit;events.push({t:p.t,exit:p.exit,long:l.symbol,short:s.symbol,netBps:net/(2*n)*10000,grossBps:g/(2*n)*10000,costBps:(entry+exit)/(2*n)*10000});}
 if(Math.abs(eq-I-gross+cost)>1e-7)throw Error("ACCOUNTING");const a=events.map(e=>e.netBps).sort((a,b)=>b-a),mean=v=>v.length?v.reduce((s,x)=>s+x,0)/v.length:null;results.push({bps,method,n:a.length,netPct:(eq/I-1)*100,markedHourlyDDPct:dd*100,meanNetBps:mean(a),withoutTopBps:mean(a.slice(1)),events});}
 return {ops,results};
}
