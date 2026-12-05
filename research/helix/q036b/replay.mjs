// Archived development replay; never activates an experiment.
export function replayWindow(window,start,end,inputs,btc,admission){
 const D=86400000,F=D/3,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["original","candidate","alwaysContinuation","neutralContinuation","cash"];
 const ok=(v,m)=>{if(!v)throw Error(m)},num=x=>typeof x==="number"&&Number.isFinite(x)||typeof x==="string"&&x.trim()!==""&&Number.isFinite(Number(x));
 function mapbars(rows,label){ok(Array.isArray(rows)&&rows.length>0,label+":BARS");const m=new Map();rows.forEach((b,i)=>{const t=rows[0][0]+i*D;ok(Array.isArray(b)&&b[0]===t&&b[6]===t+D-1&&[1,2,3,4,5,7].every(k=>num(b[k])&&Number(b[k])>0)&&Number(b[2])>=Math.max(Number(b[1]),Number(b[4]),Number(b[3]))&&Number(b[3])<=Math.min(Number(b[1]),Number(b[4])),label+":BAR:"+i);m.set(t,b);});return m;}
 const bm=mapbars(btc.klines,"BTC"),events=[],counts=[],repairs=[];
 for(const s of S){
 const x=inputs.find(x=>x.symbol===s);ok(x,"SOURCE "+s);const a=x.current,p=x.previous;const rows=r=>Array.isArray(r.klines)?r.klines:r.klines.rows;const m=mapbars(rows(a),s),pm=mapbars(rows(p),s+" prior");
 const bounds=r=>[r.start??r.funding.request.startTime,r.end??r.funding.request.endTime+1];
 ok(a.symbol===s&&p.symbol===s&&bounds(a)[0]===start&&bounds(a)[1]===end&&bounds(p)[1]===start&&m.has(end-D),"WINDOW "+s);
 for(const [t,b] of m)if(t<start&&pm.has(t))ok([0,1,2,3,4,5,6,7].every(k=>Number(b[k])===Number(pm.get(t)[k])),"OVERLAP_CONFLICT "+s+" "+t);
 const need=start-33*D;if(!m.has(need)){ok(pm.has(need),"MISSING_WARMUP "+s);m.set(need,pm.get(need));repairs.push({symbol:s,t:need});}
 const funding=Array.isArray(a.funding)?a.funding:a.funding.rows;ok(funding.length===(end-start)/F,"FUNDING_COUNT "+s);let last=-Infinity;
 const fund=funding.map((f,i)=>{const nominal=start+i*F,t=f.fundingTime;ok(f.symbol===s&&f.rateType==="Regular"&&Number.isSafeInteger(t)&&t>last&&Math.abs(t-nominal)<=60000&&num(f.fundingRate)&&num(f.markPrice)&&Number(f.markPrice)>0,"FUNDING "+s+" "+i);last=t;return {t,nominal,rate:Number(f.fundingRate),mark:Number(f.markPrice)};});
 let reserve=0,c={symbol:s,days:0,reserved:0,noOpportunity:0,opportunities:0,neutral:0};
 for(let t=start;t+3*D<end;t+=D){c.days++;const asset=[],context=[];for(let j=33;j>=2;j--){const u=t-j*D;ok(m.has(u)&&bm.has(u),"INPUT_COVERAGE");asset.push(m.get(u));context.push(bm.get(u));}const d=admission({symbol:s,contextSymbol:"BTCUSDT",t,asset,btc:context});ok(d.status!=="INVALID"&&d.executionAuthorized===false,"SIGNAL");if(t<reserve){c.reserved++;continue;}if(d.status==="NO_OPPORTUNITY"){c.noOpportunity++;continue;}c.opportunities++;if(d.neutral)c.neutral++;reserve=t+3*D;
 const entry=Number(m.get(t)[1]),exit=Number(m.get(reserve)[1]),outcomes={};for(const clock of ["actual","nominal"]){const f=fund.filter(z=>z[clock==="actual"?"t":"nominal"]>t&&z[clock==="actual"?"t":"nominal"]<=reserve);outcomes[clock]={};for(const cost of [10,25]){outcomes[clock][cost]={};for(const k of P){const q=d.directions[k]/entry,gross=q*(exit-entry)*10000,funding=f.reduce((v,z)=>v-q*z.mark*z.rate,0)*10000,fee=Math.abs(q)*(entry+exit)*cost,net=gross+funding-fee;ok([gross,funding,fee,net].every(Number.isFinite),"PNL");outcomes[clock][cost][k]={gross,funding,fee,net};}}}events.push({window,symbol:s,t,exit:reserve,neutral:d.neutral,directions:d.directions,outcomes});}
 ok(c.days===c.reserved+c.noOpportunity+c.opportunities,"COUNTS");counts.push(c);}
 events.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));return {window,repairs,counts,events};
}
export function summarize(events){
 const P=["original","candidate","alwaysContinuation","neutralContinuation","cash"];
 const clusters=a=>{let n=0,last=-Infinity;for(const e of [...a].sort((a,b)=>a.t-b.t||a.exit-b.exit)){if(e.t>=last)n++;last=Math.max(last,e.exit);}return n;};
 const mean=(a,f)=>a.length?a.reduce((v,e)=>v+f(e),0)/a.length:null;
 function summary(a,clock,cost){const val=(e,p)=>e.outcomes[clock][cost][p].net,delta=e=>val(e,"candidate")-val(e,"original");const best=a.map((e,i)=>({i,v:delta(e)})).filter(x=>x.v>0).sort((a,b)=>b.v-a.v||a.i-b.i),drop=new Set(best.slice(0,3).map(x=>x.i));return {n:a.length,clusters:clusters(a),additions:a.filter(e=>e.neutral&&e.directions.candidate!==0).length,meanBps:Object.fromEntries(P.map(p=>[p,mean(a,e=>val(e,p))])),deltaOriginalBps:mean(a,delta),deltaNeutralContinuationBps:mean(a,e=>val(e,"candidate")-val(e,"neutralContinuation")),withoutBest3DeltaBps:best.length>=3&&a.length>3?mean(a.filter((_,i)=>!drop.has(i)),delta):null};}
 return ["actual","nominal"].flatMap(clock=>[10,25].map(cost=>({clock,cost,all:summary(events,clock,cost),neutral:summary(events.filter(e=>e.neutral),clock,cost)})));
}
