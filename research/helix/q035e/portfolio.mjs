// Q035E: separate risk diagnostic only; no execution.
export function portfolio(ledger, rows, marks, start, end){
 const D=86400000,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["original","candidate","alwaysContinuation","neutralContinuation","cash"],initial=10000,cap=.25,target=1000;
 const ok=(v,m)=>{if(!v)throw Error(m)},num=x=>typeof x==="number"&&Number.isFinite(x),pos=x=>num(x)&&x>0,near=(x,y)=>num(x)&&num(y)&&Math.abs(x-y)<1e-6;
 ok(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start%D===0&&end%D===0&&end-start>3*D,"WINDOW");
 ok(ledger?.classification==="RESEARCH_ACCOUNTING_ONLY_UNVERIFIED_EXTERNAL_RECEIPTS"&&ledger.executionAuthorized===false&&Array.isArray(ledger.events)&&ledger.counts?.opportunities===ledger.events.length,"LEDGER");
 ok(Array.isArray(rows)&&Array.isArray(marks)&&marks.length===(end-start)/D*S.length,"COVERAGE");
 const m=new Map(),r=new Map(),ev=new Map(),lastExit=new Map();
 for(const x of marks){ok(S.includes(x.symbol)&&Number.isSafeInteger(x.t)&&x.t%D===0&&x.t>=start&&x.t<end&&pos(x.open)&&pos(x.close),"MARK");const k=x.symbol+"/"+x.t;ok(!m.has(k),"DUPLICATE_MARK");m.set(k,x);}
 for(const x of rows){const k=x.input?.symbol+"/"+x.input?.t;ok(!r.has(k),"DUPLICATE_ROW");r.set(k,x);}
 const events=[...ledger.events].sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));
 for(const e of events){
  const k=e.symbol+"/"+e.t,x=r.get(k)?.economics;
  ok(S.includes(e.symbol)&&Number.isSafeInteger(e.t)&&e.t%D===0&&e.t>=start&&e.exit===e.t+3*D&&e.exit<end&&!ev.has(k)&&e.t>=(lastExit.get(e.symbol)||0),"EVENT");
  ok(x&&x.symbol===e.symbol&&x.entryOpenTime===e.t&&x.exitOpenTime===e.exit&&pos(x.entryOpen)&&pos(x.exitOpen)&&near(m.get(k)?.open,x.entryOpen)&&near(m.get(e.symbol+"/"+e.exit)?.open,x.exitOpen),"EVENT_PRICE");
  ok(x.priceReceipt&&x.scheduleReceipt&&x.fundingReceipt&&e.receipts?.price===x.priceReceipt&&e.receipts?.schedule===x.scheduleReceipt&&e.receipts?.funding===x.fundingReceipt,"RECEIPT");
  ok(Array.isArray(x.funding)&&Array.isArray(x.expectedSettlementTimes)&&x.funding.length>0&&x.funding.length===x.expectedSettlementTimes.length,"FUNDING");
  x.funding.forEach((f,i)=>ok(f.symbol===e.symbol&&Number.isSafeInteger(f.t)&&f.t===x.expectedSettlementTimes[i]&&f.t>e.t&&f.t<=e.exit&&(!i||f.t>x.funding[i-1].t)&&num(f.rate)&&pos(f.mark),"SETTLEMENT"));
  for(const b of [10,25])for(const p of P){const dir=e.directions?.[p];ok([-1,0,1].includes(dir)&&(p!=="cash"||dir===0),"DIRECTION");const q=dir/x.entryOpen,g=q*(x.exitOpen-x.entryOpen)*10000,f=x.funding.reduce((s,z)=>s-q*z.mark*z.rate,0)*10000,c=Math.abs(q)*(x.entryOpen+x.exitOpen)*b;const o=e.outcomes?.[b]?.[p];ok(o&&near(o.grossBps,g)&&near(o.fundingBps,f)&&near(o.costBps,c)&&near(o.netBps,g+f-c),"RECONCILE_EVENT");}
  ev.set(k,{...e,x});lastExit.set(e.symbol,e.exit);
 }
 function correlation(a,b){const n=a.length;if(n<2)return null;const ma=a.reduce((s,x)=>s+x,0)/n,mb=b.reduce((s,x)=>s+x,0)/n;let xy=0,xx=0,yy=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;xy+=x*y;xx+=x*x;yy+=y*y;}return xx>0&&yy>0?Math.max(-1,Math.min(1,xy/Math.sqrt(xx*yy))):null;}
 const returns=Object.fromEntries(S.map(s=>[s,[]]));for(let t=start+D;t<end;t+=D)for(const s of S)returns[s].push(Math.log(m.get(s+"/"+t).close)-Math.log(m.get(s+"/"+(t-D)).close));
 const correlations=S.flatMap((s,i)=>S.slice(i+1).map(b=>({a:s,b,n:returns[s].length,r:correlation(returns[s],returns[b])})));
 function run(policy,bps,reduce){
  const fee=bps/10000,reduceFee=fee*2,active=new Map(),curve=[];let cash=initial,fees=0,funding=0,realized=0,peak=initial,dd=0,breachDays=0,peakGross=0,priorBreach=false,reductions=0,reducedNotional=0,entries=0,clipped=0;
  const price=(s,t,kind)=>m.get(s+"/"+t)[kind];
  function snapshot(t,kind){let unreal=0,gross=0,net=0;for(const [s,p] of active){const v=price(s,t,kind);unreal+=p.q*(v-p.entry);gross+=Math.abs(p.q*v);net+=p.q*v;}const equity=cash+unreal;ok(pos(equity)&&num(gross)&&num(net),"EQUITY");return {equity,gross,net,grossRatio:gross/equity,netRatio:net/equity};}
  function settle(p,until){while(p.cursor<p.e.x.funding.length&&p.e.x.funding[p.cursor].t<=until){const f=p.e.x.funding[p.cursor++],v=-p.q*f.mark*f.rate;funding+=v;cash+=v;}}
  function close(s,p,amount,v,rate){const q=p.q*amount,g=q*(v-p.entry),c=Math.abs(q)*v*rate;realized+=g;fees+=c;cash+=g-c;p.q-=q;if(amount===1)active.delete(s);}
  for(let t=start;t<end;t+=D){
   for(const p of active.values())settle(p,t);
   for(const [s,p] of active)if(p.e.exit===t){ok(p.cursor===p.e.x.funding.length,"UNSETTLED_EXIT");close(s,p,1,price(s,t,"open"),fee);}
   let a=snapshot(t,"open");
   if(reduce&&priorBreach&&a.grossRatio>cap+1e-12){
    const amount=Math.min(1,(a.gross-cap*a.equity)/(1-cap*reduceFee)/a.gross);ok(num(amount)&&amount>0&&amount<=1,"REDUCTION");
    for(const [s,p] of active)close(s,p,amount,price(s,t,"open"),reduceFee);
    reducedNotional+=a.gross*amount;reductions++;a=snapshot(t,"open");ok(a.grossRatio<=cap+1e-10,"REDUCTION_CAP");
   }
   const batch=S.map(s=>ev.get(s+"/"+t)).filter(e=>e&&e.directions[policy]!==0);
   if(batch.length){const budget=Math.max(0,(cap*a.equity-a.gross)/(1+cap*fee)),each=Math.min(target,budget/batch.length);for(const e of batch){if(each<target-1e-8)clipped++;if(each<=1e-8)continue;ok(!active.has(e.symbol),"PYRAMID");const q=e.directions[policy]*each/e.x.entryOpen,c=each*fee;active.set(e.symbol,{q,entry:e.x.entryOpen,e,cursor:0});cash-=c;fees+=c;entries++;}if(a.grossRatio<=cap+1e-12)ok(snapshot(t,"open").grossRatio<=cap+1e-10,"ENTRY_CAP");}
   for(const p of active.values())settle(p,t+D-1);
   const c=snapshot(t,"close");peak=Math.max(peak,c.equity);dd=Math.max(dd,1-c.equity/peak);peakGross=Math.max(peakGross,c.grossRatio);priorBreach=c.grossRatio>cap+1e-12;if(priorBreach)breachDays++;curve.push({t,...c});
  }
  ok(active.size===0&&near(cash,initial+realized+funding-fees),"FINAL_RECONCILIATION");
  return {policy,bps,mode:reduce?"delayedReduction":"capOnly",finalEquity:cash,returnPct:(cash/initial-1)*100,dailyCloseDrawdownPct:dd*100,peakCloseGrossPct:peakGross*100,breachDays,reductions,reducedNotional,entries,clipped,realized,funding,fees,curve};
 }
 return {classification:"Q035E_SHARED_CAPITAL_DIAGNOSTIC_UNVERIFIED_INPUTS",correlations,runs:[10,25].flatMap(b=>P.flatMap(p=>[false,true].map(d=>run(p,b,d)))),executionAuthorized:false,externalSourcesVerified:false,holdoutActivated:false};
}
export function tests(){
 const D=86400000,start=Date.UTC(2026,11,1),end=start+4*D,S=["BCHUSDT","DOGEUSDT","NEARUSDT"],P=["original","candidate","alwaysContinuation","neutralContinuation","cash"];
 function fixture(){const marks=[],rows=[],events=[];for(const s of S)for(let i=0;i<4;i++)marks.push({symbol:s,t:start+i*D,open:i===0?100:150,close:i===3?150:150});
 for(const symbol of S){const x={symbol,entryOpenTime:start,exitOpenTime:start+3*D,entryOpen:100,exitOpen:150,priceReceipt:"synthetic",scheduleReceipt:"synthetic",fundingReceipt:"synthetic",expectedSettlementTimes:[start+D,start+2*D,start+3*D],funding:[1,2,3].map(i=>({symbol,t:start+i*D,mark:150,rate:.001}))};rows.push({input:{symbol,t:start},economics:x});const dirs={original:0,candidate:1,alwaysContinuation:1,neutralContinuation:1,cash:0};const outcomes={};for(const b of [10,25])outcomes[b]=Object.fromEntries(P.map(p=>[p,dirs[p]?{grossBps:5000,fundingBps:-45,costBps:2.5*b,netBps:4955-2.5*b}:{grossBps:0,fundingBps:0,costBps:0,netBps:0}]));events.push({symbol,t:start,exit:start+3*D,directions:dirs,receipts:{price:"synthetic",schedule:"synthetic",funding:"synthetic"},outcomes});}
 return [{classification:"RESEARCH_ACCOUNTING_ONLY_UNVERIFIED_EXTERNAL_RECEIPTS",executionAuthorized:false,counts:{opportunities:3},events},rows,marks,start,end];}
 const result=portfolio(...fixture()),a=result.runs.find(x=>x.policy==="candidate"&&x.bps===25&&x.mode==="capOnly"),b=result.runs.find(x=>x.policy==="candidate"&&x.bps===25&&x.mode==="delayedReduction"),out=[];
 const check=(name,v)=>{if(!v)throw Error(name);out.push({name,passed:true});};
 check("20 distinct runs",result.runs.length===20);check("simultaneous proportional entries",a.entries===3&&a.clipped===3);check("marked breach detected",a.breachDays===3&&a.peakCloseGrossPct>25);check("delayed reduction occurs",b.reductions===1&&b.reducedNotional>0&&b.breachDays<b.breachDays+1&&b.breachDays<a.breachDays);check("cash flat",result.runs.filter(x=>x.policy==="cash").every(x=>x.finalEquity===10000));check("exact cap-only economic reconciliation",Math.abs(a.finalEquity-(10000+2500/(1+.25*.0025)*(.5-.0045-.00625)))<1e-6);check("all cash reconciles",result.runs.every(x=>Math.abs(x.finalEquity-10000-x.realized-x.funding+x.fees)<1e-6));check("no activation",!result.executionAuthorized&&!result.externalSourcesVerified);check("entry order invariant",JSON.stringify(portfolio(...fixture()))===JSON.stringify(result));check("constant close return correlation unavailable",result.correlations.every(x=>x.r===null));
 for(const [name,mut] of [["missing mark",a=>a[2].pop()],["duplicate mark",a=>a[2][1]=a[2][0]],["wrong mark open",a=>a[2][0].open=101],["funding missing",a=>a[1][0].economics.funding.pop()],["wrong settlement",a=>a[1][0].economics.funding[0].t++],["corrupt event outcome",a=>a[0].events[0].outcomes[25].candidate.netBps++],["duplicate event",a=>{a[0].events.push(a[0].events[0]);a[0].counts.opportunities++}],["missing receipt",a=>a[1][0].economics.priceReceipt=""],["zero close",a=>a[2][0].close=0]]){const a=fixture();mut(a);let rejected=false;try{portfolio(...a)}catch{rejected=true}check(name,rejected);}
 return out;
}
