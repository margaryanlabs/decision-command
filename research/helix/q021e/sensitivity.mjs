// Conditional funding sensitivity; not a settlement reconstruction.
export function sensitivity(symbol,klines,funding,context,markBars,start,end){
 const D=86400000,F=D/3,W=start-32*D,avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 if(!["BCHUSDT","DOGEUSDT","NEARUSDT"].includes(symbol)||start%D||end%D||klines.length!==(end-W)/D||funding.length!==(end-start)/F)throw Error("COUNT");
 const b=klines.map((r,i)=>{const t=W+i*D,[o,h,l,c]=r.slice(1,5).map(Number),v=Number(r[7]);if(r[0]!==t||r[6]!==t+D-1||![o,h,l,c,v].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("BAR");return {t,o,c,v};});
 const ctx=new Map();if(context.symbol!=="BTCUSDT"||context.start>start-33*D||context.end<end||context.klines.length!==(context.end-context.start)/D)throw Error("CONTEXT");
 context.klines.forEach((r,i)=>{const t=context.start+i*D,[o,h,l,c]=r.slice(1,5).map(Number);if(r[0]!==t||r[6]!==t+D-1||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("CONTEXT_BAR");ctx.set(t,c);});
 const m=new Map();if(markBars.symbol!==symbol||markBars.interval!=="8h"||markBars.start!==Date.UTC(2023,0,1)||markBars.end!==Date.UTC(2024,0,1)||markBars.klines.length!==1095)throw Error("MARK_IDENTITY");
 markBars.klines.forEach((r,i)=>{const t=markBars.start+i*F,[o,h,l,c]=r.slice(1,5).map(Number);if(r[0]!==t||r[6]!==t+F-1||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("MARK_BAR");m.set(t,{low:l,high:h});});
 const f=funding.map((r,i)=>{const t=r.fundingTime,n=start+i*F,rate=Number(r.fundingRate),mark=Number(r.markPrice);if(r.symbol!==symbol||r.rateType!=="Regular"||!Number.isSafeInteger(t)||t<start||t>=end||Math.abs(t-n)>60000||(i&&t<=funding[i-1].fundingTime)||typeof r.fundingRate!=="string"||!r.fundingRate.trim()||!Number.isFinite(rate)||Math.abs(rate)>.01)throw Error("FUNDING");const bar=m.get(Math.floor(t/F)*F);if(!bar)throw Error("MARK_GAP");if(r.markPrice==="")return {t,n,rate,lo:.95*bar.low,hi:1.05*bar.high,missing:true};if(!Number.isFinite(mark)||mark<=0)throw Error("KNOWN_MARK");return {t,n,rate,lo:mark,hi:mark,missing:false};});
 const ops=[];
 for(let i=33;i+3<b.length;){const j=i-2,r=Math.log(b[j].c/b[j-1].c),past=Array.from({length:30},(_,k)=>Math.log(b[j-30+k].c/b[j-31+k].c)),mu=avg(past),sd=Math.sqrt(past.reduce((s,x)=>s+(x-mu)**2,0)/29),v=b[j].v/avg(b.slice(j-30,j).map(x=>x.v));if(!(sd>0&&Math.abs(r-mu)>=2.5*sd&&v>=1.5&&Math.sign(r)!==0)){i++;continue;}const t=b[i].t,c=ctx.get(t-3*D),base=ctx.get(t-33*D);if(!(c>0&&base>0))throw Error("CONTEXT_GAP");const btcReturn=c/base-1,choice=Math.abs(btcReturn)<.05?"WAIT":Math.sign(btcReturn)===Math.sign(r)?"continuation":"recovery";ops.push({i,t,exit:b[i+3].t,shock:r,z:(r-mu)/sd,volumeRatio:v,btcReturn,choice});i+=3;}
 const results=[];
 for(const clock of ["t","n"])for(const bps of [10,25])for(const method of ["adaptive","continuation","recovery"])for(const scenario of ["adverse","base","favorable"]){
 let eq=10000,peak=eq,dd=0,gross=0,fund=0,cost=0,missingSettlements=0;const events=[];
 const mark=e=>{if(!Number.isFinite(e)||e<=0)throw Error("EQUITY");peak=Math.max(peak,e);dd=Math.max(dd,1-e/peak);};
 for(const o of ops){const choice=method==="adaptive"?o.choice:method;if(choice==="WAIT")continue;const i=o.i,n=eq*.1,q=(choice==="continuation"?1:-1)*Math.sign(o.shock)*n/b[i].o,entry=n*bps/10000,exit=Math.abs(q)*b[i+3].o*bps/10000;
 const settle=t=>f.filter(x=>x[clock]>o.t&&x[clock]<=t).reduce((s,x)=>{const a=-q*x.rate*x.lo,z=-q*x.rate*x.hi;return s+(scenario==="adverse"?Math.min(a,z):scenario==="favorable"?Math.max(a,z):(a+z)/2);},0);
 mark(eq-entry);for(let j=i;j<i+3;j++)mark(eq-entry+q*(b[j].c-b[i].o)+settle(b[j].t+D-1));const g=q*(b[i+3].o-b[i].o),v=settle(o.exit),c=entry+exit,net=g+v-c;eq+=net;gross+=g;fund+=v;cost+=c;mark(eq);const missing=f.filter(x=>x.missing&&x[clock]>o.t&&x[clock]<=o.exit).length;missingSettlements+=missing;
 events.push({t:o.t,exit:o.exit,choice,grossBps:g/n*10000,fundingBps:v/n*10000,costBps:c/n*10000,netBps:net/n*10000,missingSettlements:missing});}
 if(Math.abs(eq-10000-gross-fund+cost)>1e-7||events.some(e=>Math.abs(e.grossBps+e.fundingBps-e.costBps-e.netBps)>1e-7))throw Error("ACCOUNTING");
 results.push({clock,bps,method,scenario,n:events.length,netPct:(eq/10000-1)*100,grossPct:gross/100,fundingPct:fund/100,costPct:cost/100,ddPct:dd*100,missingSettlements,events});}
 for(const clock of ["t","n"])for(const bps of [10,25])for(const method of ["adaptive","continuation","recovery"]){const [a,b,c]=["adverse","base","favorable"].map(scenario=>results.find(r=>r.clock===clock&&r.bps===bps&&r.method===method&&r.scenario===scenario));if(a.n!==b.n||b.n!==c.n||a.netPct>b.netPct+1e-8||b.netPct>c.netPct+1e-8||a.events.some((e,i)=>e.t!==b.events[i].t||e.t!==c.events[i].t||e.netBps>b.events[i].netBps+1e-8||b.events[i].netBps>c.events[i].netBps+1e-8))throw Error("SCENARIO_ORDER");}
 return {ops,results};
}
