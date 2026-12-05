import {qualify} from '../q040d/qualify.mjs';
function bounded(markRecords,fundingRecords,context,qualify){
 const D=86400000,F=D/3,T=Date.UTC(2023,0,1),M=Date.UTC(2023,6,1),E=Date.UTC(2024,0,1),ok=(v,m)=>{if(!v)throw Error(m)},avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 ok(qualify(markRecords,fundingRecords).rangeContainmentSupportedForObserved,"MARK_CONTAINMENT");
 function bars(k,start,end,volume){ok(k.length===(end-start)/D,"BAR_COUNT");return k.map((r,i)=>{const t=start+i*D,[o,h,l,c]=r.slice(1,5).map(Number),v=Number(r[7]);ok(r[0]===t&&r[6]===t+D-1&&[o,h,l,c].every(x=>Number.isFinite(x)&&x>0)&&h>=Math.max(o,c,l)&&l<=Math.min(o,c)&&(!volume||Number.isFinite(v)&&v>0),"BAR");return {t,o,c,v};});}
 ok(context.symbol==="BTCUSDT"&&context.start===T-33*D&&context.end===E,"CONTEXT");
 const ctx=new Map(bars(context.klines,context.start,context.end,false).map(x=>[x.t,x.c]));
 const cases=[];
 for(const a of fundingRecords){
 const {symbol,start,end}=a,id=start===T?"H1":"H2",W=start-32*D;
 const b=bars(a.klines,W,end,true),mk=markRecords.find(x=>x.args.symbol===symbol).result.structuredContent.result;
 const f=a.funding.map((r,i)=>{const t=r.fundingTime,n=start+i*F,rate=Number(r.fundingRate),k=mk[Math.floor((t-T)/D)],known=r.markPrice!=="";return {t,n,rate,lo:known?Number(r.markPrice):Number(k[3]),hi:known?Number(r.markPrice):Number(k[2]),known};});
 const ops=[];
 for(let i=33;i+3<b.length;){const j=i-2,r=Math.log(b[j].c/b[j-1].c),past=Array.from({length:30},(_,k)=>Math.log(b[j-30+k].c/b[j-31+k].c)),m=avg(past),sd=Math.sqrt(past.reduce((s,x)=>s+(x-m)**2,0)/29),v=b[j].v/avg(b.slice(j-30,j).map(x=>x.v));if(!(sd>0&&Math.abs(r-m)>=2.5*sd&&v>=1.5&&Math.sign(r)!==0)){i++;continue;}const t=b[i].t,c=ctx.get(t-3*D),base=ctx.get(t-33*D);ok(c>0&&base>0,"CONTEXT_GAP");const btcReturn=c/base-1,choice=Math.abs(btcReturn)<.05?"WAIT":Math.sign(btcReturn)===Math.sign(r)?"continuation":"recovery";ops.push({i,t,exit:b[i+3].t,shock:r,choice});i+=3;}
 for(const clock of ["t","n"])for(const bps of [10,25])for(const method of ["adaptive","continuation","recovery"]){
 let lo=10000,hi=10000,peakHi=10000,ddUpper=0;const events=[];
 const observe=(l,h)=>{ok(Number.isFinite(l)&&Number.isFinite(h)&&l>0&&h>=l,"EQUITY");peakHi=Math.max(peakHi,h);ddUpper=Math.max(ddUpper,1-l/peakHi);};
 for(const o of ops){const choice=method==="adaptive"?o.choice:method;if(choice==="WAIT")continue;
 const i=o.i,q=(choice==="continuation"?1:-1)*Math.sign(o.shock)*.1/b[i].o,entryCost=.1*bps/10000,exitCost=Math.abs(q)*b[i+3].o*bps/10000;
 const settle=t=>{let l=0,h=0,missing=0;for(const x of f){if(x[clock]<=o.t||x[clock]>t)continue;const z=-q*x.rate,u=z*x.lo,v=z*x.hi;l+=Math.min(u,v);h+=Math.max(u,v);if(!x.known)missing++;}return {l,h,missing};};
 observe(lo*(1-entryCost),hi*(1-entryCost));
 for(let j=i;j<i+3;j++){const s=settle(b[j].t+D-1),g=q*(b[j].c-b[i].o);observe(lo*(1-entryCost+g+s.l),hi*(1-entryCost+g+s.h));}
 const s=settle(o.exit),g=q*(b[i+3].o-b[i].o),nlo=g+s.l-entryCost-exitCost,nhi=g+s.h-entryCost-exitCost;
 ok(1+nlo>0&&nhi>=nlo,"FACTOR");lo*=1+nlo;hi*=1+nhi;observe(lo,hi);
 events.push({t:o.t,exit:o.exit,choice,netLowBps:nlo/.1*10000,netHighBps:nhi/.1*10000,missingMarks:s.missing});
 }
 cases.push({id,symbol,clock,bps,method,opportunities:ops.length,selected:events.length,netLowPct:(lo/10000-1)*100,netHighPct:(hi/10000-1)*100,ddUpperPct:ddUpper*100,events});
 }}
 const summary=[];
 for(const id of ["H1","H2"])for(const clock of ["t","n"])for(const bps of [10,25]){
 const groups=Object.fromEntries(["adaptive","continuation","recovery"].map(method=>{const x=cases.filter(z=>z.id===id&&z.clock===clock&&z.bps===bps&&z.method===method);ok(x.length===3,"SLEEVES");const ev=x.flatMap(z=>z.events),low=ev.map(e=>e.netLowBps),high=ev.map(e=>e.netHighBps);return [method,{n:ev.length,opportunities:x.reduce((s,z)=>s+z.opportunities,0),netLowPct:avg(x.map(z=>z.netLowPct)),netHighPct:avg(x.map(z=>z.netHighPct)),meanLowBps:low.length?avg(low):null,meanHighBps:high.length?avg(high):null,leaveOneOutLowBps:low.length>1?(low.reduce((s,z)=>s+z,0)-Math.max(...low))/(low.length-1):null,ddUpperPct:Math.max(...x.map(z=>z.ddUpperPct)),missingMarks:ev.reduce((s,e)=>s+e.missingMarks,0)}];}));
 const a=groups.adaptive,c=groups.continuation,r=groups.recovery,gates={positive:a.netLowPct>0,meanPositive:a.meanLowBps!==null&&a.meanLowBps>0,beatsBoth:a.netLowPct>Math.max(0,c.netHighPct,r.netHighPct),drawdown:a.ddUpperPct<=6,minimum:a.n>=10,leaveOneOut:a.leaveOneOutLowBps!==null&&a.leaveOneOutLowBps>0};
 summary.push({id,clock,bps,...groups,gates,robustPass:Object.values(gates).every(Boolean),optimisticFailure:a.netHighPct<=0||a.netHighPct<=Math.max(c.netLowPct,r.netLowPct)});
 }
 const pooled=summary.filter(x=>x.clock==="t"&&x.bps===10).reduce((s,x)=>s+x.adaptive.n,0);
 return {classification:"CONDITIONAL_FUNDING_INTERVAL_DIAGNOSTIC",summary,cases,pooledSelected:pooled,robustPass:pooled>=30&&summary.every(x=>x.robustPass),executionAuthorized:false,holdoutActivated:false};
}
export function run(markRecords,fundingRecords,context){return bounded(markRecords,fundingRecords,context,qualify);}
