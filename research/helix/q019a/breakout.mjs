// Q019A frozen daily structural breakout challenger; research only.
export function breakout(symbol,klines,funding,start,end){
 const D=86400000,F=D/3,W=start-22*D,I=10000;
 if(!Array.isArray(klines)||klines.length!==(end-W)/D||!Array.isArray(funding)||funding.length!==(end-start)/F)throw Error("COUNT");
 const b=klines.map((r,i)=>{const t=W+i*D,[o,h,l,c]=r.slice(1,5).map(Number);if(r[0]!==t||r[6]!==t+D-1||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("BAR");return {t,o,h,l,c};});
 const f=funding.map((r,i)=>{const t=r.fundingTime,n=start+i*F,rate=Number(r.fundingRate),mark=Number(r.markPrice);if(r.symbol!==symbol||r.rateType!=="Regular"||!Number.isSafeInteger(t)||t<start||t>=end||Math.abs(t-n)>60000||(i&&t<=funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(rate)||Math.abs(rate)>.01||!Number.isFinite(mark)||mark<=0)throw Error("FUNDING");return {t,n,rate,mark};});
 const ops=[];
 for(let i=22;i+7<b.length;i+=7){
 const j=i-2,past=b.slice(j-20,j),hi=Math.max(...past.map(x=>x.h)),lo=Math.min(...past.map(x=>x.l)),c=b[j].c;
 const side=c>hi?1:c<lo?-1:0,momentum=Math.sign(c/b[j-20].c-1);
 ops.push({i,t:b[i].t,exit:b[i+7].t,side,momentum,hi,lo,signalClose:c});
 }
 const results=[];
 for(const clock of ["t","n"])for(const bps of [10,25])for(const method of ["breakout","momentum"]){
 let eq=I,peak=I,dd=0,gross=0,fund=0,cost=0,turn=0;const events=[];
 const mark=e=>{if(!Number.isFinite(e)||e<=0)throw Error("EQUITY");peak=Math.max(peak,e);dd=Math.max(dd,1-e/peak);};
 for(const o of ops){
 const side=method==="breakout"?o.side:o.momentum;if(!side)continue;
 const i=o.i,n=eq*.1,q=side*n/b[i].o,entryCost=n*bps/10000,exitNotional=Math.abs(q)*b[i+7].o,exitCost=exitNotional*bps/10000;
 const settle=t=>f.filter(x=>x[clock]>o.t&&x[clock]<=t).reduce((s,x)=>s-q*x.mark*x.rate,0);
 mark(eq-entryCost);for(let j=i;j<i+7;j++)mark(eq-entryCost+q*(b[j].c-b[i].o)+settle(b[j].t+D-1));
 const g=q*(b[i+7].o-b[i].o),v=settle(o.exit),c=entryCost+exitCost,net=g+v-c;
 eq+=net;gross+=g;fund+=v;cost+=c;turn+=n+exitNotional;mark(eq);
 events.push({t:o.t,exit:o.exit,side,grossBps:g/n*10000,fundingBps:v/n*10000,costBps:c/n*10000,netBps:net/n*10000});
 }
 if(Math.abs(eq-I-gross-fund+cost)>1e-7)throw Error("ACCOUNTING");
 const sum=events.reduce((s,e)=>s+e.netBps,0);
 results.push({symbol,start,end,clock,bps,method,opportunities:ops.length,completed:events.length,grossPct:gross/100,fundingPct:fund/100,costPct:cost/100,netPct:(eq/I-1)*100,turnoverMultiple:turn/I,dailyMarkedDDPct:dd*100,meanNetBps:events.length?sum/events.length:null,netBpsPerOpportunity:ops.length?sum/ops.length:null,events});
 }
 return {ops,results};
}
