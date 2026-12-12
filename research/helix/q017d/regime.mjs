// Q017D frozen volatility-regime challenger. Research only.
export function regimeStudy(symbol,klines,funding,start,end){
 const D=86400000,F=D/3,W=start-64*D,I=10000;
 if(!Array.isArray(klines)||klines.length!==(end-W)/D||!Array.isArray(funding)||funding.length!==(end-start)/F)throw Error("COUNT");
 const b=klines.map((r,i)=>{const t=W+i*D,[o,h,l,c]=r.slice(1,5).map(Number);if(r[0]!==t||r[6]!==t+D-1||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("BAR");return {t,o,c};});
 const f=funding.map((r,i)=>{const t=r.fundingTime,rate=Number(r.fundingRate),mark=Number(r.markPrice);if(r.symbol!==symbol||r.rateType!=="Regular"||!Number.isSafeInteger(t)||t<start||t>=end||Math.abs(t-(start+i*F))>60000||(i&&t<=funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(rate)||Math.abs(rate)>.01||!Number.isFinite(mark)||mark<=0)throw Error("FUNDING");return {t,rate,mark};});
 const sd=a=>{const m=a.reduce((s,x)=>s+x,0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1));};
 const opportunities=[];
 for(let i=64;i+7<b.length;i+=7){
  const past=b.slice(i-63,i-1).map(x=>x.c),r=past.slice(1).map((v,j)=>Math.log(v/past[j]));
  const side=Math.sign(past.at(-1)/past.at(-15)-1);
  if(!side)continue;
  const recent=sd(r.slice(-14)),prior=sd(r.slice(-61,-14)),ratio=prior>0?recent/prior:null;
  const eligible=ratio!==null&&ratio<=.8;
  const entry=b[i],exit=b[i+7],g=side*(exit.o/entry.o-1),q=side/entry.o;
  const fund=f.filter(x=>x.t>entry.t&&x.t<=exit.t).reduce((s,x)=>s-q*x.mark*x.rate,0);
  opportunities.push({t:entry.t,exit:exit.t,side,ratio,eligible,gross:g,funding:fund,turnover:1+exit.o/entry.o});
 }
 const results=[];
 for(const bps of [10,25])for(const method of ["fixed","filtered"]){
  let eq=I,peak=I,dd=0,gross=0,fund=0,fee=0,turnover=0;const events=[];
  for(const o of opportunities){
   if(method==="filtered"&&!o.eligible)continue;
   const n=eq*.2,g=n*o.gross,f=n*o.funding,c=n*o.turnover*bps/10000,net=g+f-c;
   eq+=net;gross+=g;fund+=f;fee+=c;turnover+=n*o.turnover;
   if(!Number.isFinite(eq)||eq<=0)throw Error("EQUITY");
   peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);events.push({t:o.t,netBps:net/n*10000});
  }
  if(Math.abs(eq-I-gross-fund+fee)>1e-7)throw Error("ACCOUNTING");
  results.push({symbol,start,end,bps,method,opportunities:opportunities.length,completed:events.length,grossPct:gross/I*100,fundingPct:fund/I*100,costPct:fee/I*100,netPct:(eq/I-1)*100,turnoverMultiple:turnover/I,realizedDrawdownPct:dd*100,meanNetBps:events.length?events.reduce((s,x)=>s+x.netBps,0)/events.length:null,netBpsPerOpportunity:opportunities.length?events.reduce((s,x)=>s+x.netBps,0)/opportunities.length:null,events});
 }
 return {opportunities,results};
}
