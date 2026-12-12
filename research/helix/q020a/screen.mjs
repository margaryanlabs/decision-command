// Q020A fixed protocol; retrospective research only.
export function screen(symbol,klines,funding,start,end){
 const H=3600000,D=24*H,F=8*H,I=10000,W=start-H;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||start%D||end-start!==45*D||klines.length!==(end-W)/H||funding.length!==(end-start)/F)throw Error("COUNT_OR_WINDOW");
 const dec=x=>typeof x==="string"&&/^\d+(\.\d+)?$/.test(x)&&Number.isFinite(+x);
 const b=klines.map((r,i)=>{let t=W+i*H; if(!Array.isArray(r)||r.length<11||r[0]!==t||r[6]!==t+H-1||![1,2,3,4,7,10].every(k=>dec(r[k])))throw Error("BAR_SCHEMA");const [o,h,l,c,v,buy]=[1,2,3,4,7,10].map(k=>+r[k]);if(!(o>0&&c>0&&l>0&&h>=Math.max(o,c,l)&&l<=Math.min(o,c)&&v>0&&buy>=0&&buy<=v))throw Error("BAR_VALUES");return {t,o,h,l,c,v,buy};});
 for(let i=0;i<funding.length;i++){const r=funding[i];if(r.symbol!==symbol||!Number.isSafeInteger(r.fundingTime)||Math.abs(r.fundingTime-(start+i*F))>60000||(i&&r.fundingTime<=funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(+r.fundingRate)||!dec(r.markPrice)||+r.markPrice<=0)throw Error("FUNDING");}
 const ops=[];
 for(let t=start+H;t<end;t+=F){const i=(t-W)/H,j=i-2,k=i+6;if(k>=b.length)throw Error("EXIT");if(funding.some(r=>r.fundingTime>=t&&r.fundingTime<=t+6*H))throw Error("FUNDING_IN_HOLD");const signal=b[j],flow=2*signal.buy/signal.v-1,ret=(signal.c/signal.o-1)*10000,priceSide=Math.sign(ret),side=Math.abs(flow)>=.10&&Math.abs(ret)>=10&&Math.sign(flow)===-priceSide?priceSide:0;ops.push({t,exit:t+6*H,i,k,flow,ret,side,priceSide});}
 const results=[];
 for(const bps of [10,25])for(const method of ["divergence","priceControl"]){let eq=I,peak=I,dd=0,gross=0,cost=0;const events=[];const mark=x=>{if(!Number.isFinite(x)||x<=0)throw Error("EQUITY");peak=Math.max(peak,x);dd=Math.max(dd,1-x/peak);};for(const p of ops){const side=method==="divergence"?p.side:p.priceSide;if(!side)continue;const n=eq*.1,q=side*n/b[p.i].o,entry=n*bps/10000,exit=Math.abs(q)*b[p.k].o*bps/10000,g=q*(b[p.k].o-b[p.i].o),net=g-entry-exit;mark(eq-entry);for(let j=p.i;j<p.k;j++)mark(eq-entry+q*(b[j].c-b[p.i].o));eq+=net;mark(eq);gross+=g;cost+=entry+exit;events.push({t:p.t,exit:p.exit,side,grossBps:g/n*10000,costBps:(entry+exit)/n*10000,netBps:net/n*10000});}if(Math.abs(eq-I-gross+cost)>1e-7)throw Error("ACCOUNTING");const sum=events.reduce((a,e)=>a+e.netBps,0);results.push({bps,method,n:events.length,netPct:(eq/I-1)*100,markedHourlyDDPct:dd*100,meanNetBps:events.length?sum/events.length:null,netBpsPerOpportunity:sum/ops.length,events});}
 return {ops,results};
}
