// Q017B frozen matched spot/perp carry diagnostic, never execution authority.
export function carry(symbol,spot,perp,funding){
 const D=86400000,H=D/3,START=Date.UTC(2026,0,1),MID=Date.UTC(2026,6,1),END=Date.UTC(2026,10,1),WARM=START-14*D,N=28,I=10000;
 const valid=(a,n)=>Array.isArray(a)&&a.length===n;
 if(!valid(spot,(END-WARM)/D)||!valid(perp,spot.length)||!valid(funding,(END-WARM)/H))throw Error("DATA_COUNT");
 function bars(a){return a.map((x,i)=>{const t=WARM+i*D,[o,h,l,c]=x.slice(1,5).map(Number);if(x[0]!==t||x[6]!==t+D-1||![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("CANDLE");return {t,o,h,l,c};});}
 const s=bars(spot),p=bars(perp);
 const f=funding.map((x,i)=>{const t=x.fundingTime,r=Number(x.fundingRate),m=Number(x.markPrice);if(x.symbol!==symbol||x.rateType!=="Regular"||!Number.isSafeInteger(t)||t<WARM||t>=END||Math.abs(t-(WARM+i*H))>60000||(i&&t<=funding[i-1].fundingTime)||typeof x.fundingRate!=="string"||!x.fundingRate.trim()||!Number.isFinite(r)||Math.abs(r)>.01||!Number.isFinite(m)||m<=0)throw Error("FUNDING");return {t,r,m};});
 const results=[];
 for(const [start,end] of [[START,MID],[MID,END]])for(const cost of [{name:"base",bps:10,mismatch:5,annual:.04},{name:"stress",bps:25,mismatch:10,annual:.08}])for(const method of ["conditional","fixed"]){
 let eq=I,peak=I,dd=0,gross=0,received=0,exec=0,mismatch=0,capital=0,turnover=0,episodes=0,signals=0,marginVeto=0,minStressMargin=null,maxMismatch=0,curve=[],blocks=[];
 for(let t=start;t<end;t+=N*D){
 const i=(t-WARM)/D,finish=t+N*D;
 if(finish>end){for(let u=t;u<end;u+=D)curve.push(eq);break;}
 const previous=f.filter(x=>x.t<t-D).slice(-21);
 if(previous.length!==21)throw Error("WARMUP");
 const expected=previous.reduce((a,x)=>a+x.r,0)/21*84,threshold=4*15/10000+2.5*.04*N/365;
 const enter=method==="fixed"||expected>threshold;if(enter)signals++;
 if(!enter){blocks.push({t,expected,threshold,entered:false});for(let j=0;j<N;j++)curve.push(eq);continue;}
 const initial=eq,q=.10*initial/Math.max(s[i].o,p[i].o),spotOpen=s[i].o,perpOpen=p[i].o,collateral=1.5*q*perpOpen,locked=q*spotOpen+collateral;
 const g0=gross,f0=received,e0=exec,m0=mismatch,c0=capital;
 function charge(notional){turnover+=notional;const a=notional*cost.bps/10000,b=notional*cost.mismatch/10000;exec+=a;mismatch+=b;eq-=a+b;maxMismatch=Math.max(maxMismatch,b);}
 charge(q*(spotOpen+perpOpen));
 let fund=0,prevS=spotOpen,prevP=perpOpen,failed=false,last=i;
 for(let j=i;j<i+N;j++){
 const a=s[j],b=p[j];
 const delta=q*((a.c-prevS)-(b.c-prevP));gross+=delta;eq+=delta;prevS=a.c;prevP=b.c;
 const daily=f.filter(x=>x.t>a.t&&x.t<=a.t+D-1 || j>i&&x.t===a.t);for(const x of daily){const v=q*x.m*x.r;received+=v;fund+=v;eq+=v;}
 const cc=locked*cost.annual/365;capital+=cc;eq-=cc;
 const shock=b.h*1.5,stressMargin=collateral+q*(perpOpen-shock)+fund-(q*shock*.01);
 minStressMargin=minStressMargin===null?stressMargin:Math.min(minStressMargin,stressMargin);
 last=j;if(stressMargin<=0){marginVeto++;failed=true;}
 if(j===i+N-1||failed)charge(q*(a.c+b.c));
 peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);curve.push(eq);
 if(!Number.isFinite(eq)||eq<=0)throw Error("EQUITY");
 if(failed){for(let k=j+1;k<i+N;k++)curve.push(eq);break;}
 }
 episodes++;blocks.push({t,exit:s[last].t+D-1,expected,threshold,entered:true,marginVeto:failed,gross:gross-g0,funding:received-f0,execution:exec-e0,mismatch:mismatch-m0,capital:capital-c0,net:eq-initial});
 }
 if(curve.length!==(end-start)/D||Math.abs(eq-I-gross-received+exec+mismatch+capital)>1e-7)throw Error("RECONCILIATION");
 results.push({symbol,start,end,method,cost:cost.name,grossPct:gross/I*100,fundingPct:received/I*100,executionPct:exec/I*100,mismatchPct:mismatch/I*100,capitalPct:capital/I*100,netPct:(eq/I-1)*100,turnoverMultiple:turnover/I,drawdownPct:dd*100,episodes,signals,marginVeto,minStressMargin,maxMismatch,blocks,curve});
 }
 return results;
}
