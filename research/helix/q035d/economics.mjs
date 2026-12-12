// Q035D — research accounting only. External receipt strings are references, not verification.
import {admission} from '../q035c/admission.mjs';
function evaluateLedger(rows, start, end, decide){
 const D=86400000, symbols=["BCHUSDT","DOGEUSDT","NEARUSDT"], policies=["original","candidate","alwaysContinuation","neutralContinuation","cash"];
 const fail=m=>{throw Error(m)},ok=(x,m)=>{if(!x)fail(m)},finite=x=>typeof x==="number"&&Number.isFinite(x),positive=x=>finite(x)&&x>0;
 ok(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start%D===0&&end%D===0&&end-start>3*D&&typeof decide==="function","WINDOW");
 const days=(end-start)/D-3;
 ok(Array.isArray(rows)&&rows.length===days*symbols.length,"DAILY_COVERAGE");
 const map=new Map();
 for(const row of rows){ok(row&&row.input&&symbols.includes(row.input.symbol)&&Number.isSafeInteger(row.input.t)&&row.input.t>=start&&row.input.t+3*D<end&&row.input.t%D===0,"ROW_ID");const k=row.input.symbol+"/"+row.input.t;ok(!map.has(k),"DUPLICATE_DAY");map.set(k,row);}
 const reserve=new Map(),events=[],counts={eligibleDays:rows.length,reserved:0,noOpportunity:0,opportunities:0};
 for(let t=start;t+3*D<end;t+=D)for(const symbol of symbols){
  const row=map.get(symbol+"/"+t);ok(row,"MISSING_DAY");
  const d=decide(row.input);ok(d&&d.executionAuthorized===false&&["NO_OPPORTUNITY","RESEARCH_OPPORTUNITY"].includes(d.status),"INVALID_SIGNAL_INPUT");
  if(t<(reserve.get(symbol)||0)){counts.reserved++;continue;}
  if(d.status==="NO_OPPORTUNITY"){counts.noOpportunity++;continue;}
  ok(d.reserveUntil===t+3*D&&typeof d.neutral==="boolean"&&d.features&&finite(d.features.shock)&&d.features.shock!==0,"SIGNAL");
  const sign=Math.sign(d.features.shock),dirs=d.directions;
  ok(dirs&&policies.every(p=>[-1,0,1].includes(dirs[p]))&&dirs.cash===0&&dirs.alwaysContinuation===sign&&dirs.neutralContinuation===(d.neutral?sign:dirs.original)&&(d.neutral?dirs.original===0&&[0,sign].includes(dirs.candidate):dirs.original!==0&&dirs.candidate===dirs.original),"CONTROL");
  reserve.set(symbol,t+3*D);counts.opportunities++;
  const e=row.economics,exit=t+3*D;
  ok(e&&e.symbol===symbol&&e.entryOpenTime===t&&e.exitOpenTime===exit&&positive(e.entryOpen)&&positive(e.exitOpen),"PRICE");
  ok(typeof e.priceReceipt==="string"&&e.priceReceipt.trim()&&typeof e.scheduleReceipt==="string"&&e.scheduleReceipt.trim()&&typeof e.fundingReceipt==="string"&&e.fundingReceipt.trim(),"RECEIPTS");
  ok(Array.isArray(e.expectedSettlementTimes)&&Array.isArray(e.funding)&&e.expectedSettlementTimes.length===e.funding.length&&e.expectedSettlementTimes.length>0,"FUNDING_COVERAGE");
  for(let i=0;i<e.funding.length;i++){
   const expected=e.expectedSettlementTimes[i],f=e.funding[i];
   ok(Number.isSafeInteger(expected)&&expected>t&&expected<=exit&&(!i||expected>e.expectedSettlementTimes[i-1])&&f&&f.symbol===symbol&&f.t===expected&&finite(f.rate)&&positive(f.mark),"FUNDING_SETTLEMENT");
  }
  const outcomes={};
  for(const bps of [10,25]){
   outcomes[bps]={};
   for(const p of policies){
    const q=dirs[p]/e.entryOpen,gross=q*(e.exitOpen-e.entryOpen),funding=e.funding.reduce((s,f)=>s-q*f.mark*f.rate,0),cost=Math.abs(q)*(e.entryOpen+e.exitOpen)*bps/10000,net=gross+funding-cost;
    ok([gross,funding,cost,net].every(finite),"NONFINITE_PNL");outcomes[bps][p]={grossBps:gross*10000,fundingBps:funding*10000,costBps:cost*10000,netBps:net*10000};
   }
  }
  events.push({symbol,t,exit,neutral:d.neutral,directions:dirs,receipts:{price:e.priceReceipt,schedule:e.scheduleReceipt,funding:e.fundingReceipt},outcomes});
 }
 ok(counts.reserved+counts.noOpportunity+counts.opportunities===counts.eligibleDays,"COUNT_RECONCILE");
 const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0),mean=(a,f)=>a.length?sum(a,f)/a.length:null;
 function clusterCount(a){let n=0,last=-Infinity;for(const e of [...a].sort((a,b)=>a.t-b.t||a.exit-b.exit)){if(e.t>=last)n++;last=Math.max(last,e.exit);}return n;}
 function summary(a,bps){
  const get=(e,p)=>e.outcomes[bps][p].netBps,delta=e=>get(e,"candidate")-get(e,"original");
  const stress=n=>{const positive=a.map((e,i)=>({i,d:delta(e)})).filter(x=>x.d>0).sort((a,b)=>b.d-a.d||a.i-b.i);if(positive.length<n||a.length<=n)return null;const remove=new Set(positive.slice(0,n).map(x=>x.i));return mean(a.filter((_,i)=>!remove.has(i)),delta);};
  return {n:a.length,clusters:clusterCount(a),additions:a.filter(e=>e.neutral&&e.directions.candidate!==0).length,policies:Object.fromEntries(policies.map(p=>[p,Object.fromEntries(["grossBps","fundingBps","costBps","netBps"].map(k=>[k,mean(a,e=>e.outcomes[bps][p][k])]))])),deltaOriginalBps:mean(a,delta),deltaNeutralContinuationBps:mean(a,e=>get(e,"candidate")-get(e,"neutralContinuation")),withoutBest1Bps:stress(1),withoutBest3Bps:stress(3)};
 }
 const neutral=events.filter(e=>e.neutral),quarter=t=>{const d=new Date(t);return d.getUTCFullYear()+"-Q"+(Math.floor(d.getUTCMonth()/3)+1);},quarters=[...new Set(rows.map(r=>quarter(r.input.t)))].sort();
 const scenarios=[10,25].map(bps=>{
  const all=summary(events,bps),n=summary(neutral,bps);
  const gates={neutralCount:n.n>=30,additions:n.additions>=15,clusters:n.clusters>=20,positiveCandidate:n.policies.candidate.netBps>0,beatsOriginal:n.deltaOriginalBps>0,beatsNeutralContinuation:n.deltaNeutralContinuationBps>0,withoutBest3:n.withoutBest3Bps>0};
  return {bps,all,neutral:n,bySymbol:symbols.map(symbol=>({symbol,all:summary(events.filter(e=>e.symbol===symbol),bps),neutral:summary(neutral.filter(e=>e.symbol===symbol),bps)})),byQuarter:quarters.map(q=>({quarter:q,all:summary(events.filter(e=>quarter(e.t)===q),bps),neutral:summary(neutral.filter(e=>quarter(e.t)===q),bps)})),gates};
 });
 return {classification:"RESEARCH_ACCOUNTING_ONLY_UNVERIFIED_EXTERNAL_RECEIPTS",counts,events,scenarios,numericGatesPassed:scenarios.every(s=>Object.values(s.gates).every(Boolean)),externalSourcesVerified:false,holdoutActivated:false,executionAuthorized:false};
}
export function evaluateHoldout(rows){return evaluateLedger(rows,Date.UTC(2026,11,1),Date.UTC(2027,5,1),admission);}
export function economicsTests(){
 const D=86400000,start=Date.UTC(2026,11,1),end=start+7*D,syms=["BCHUSDT","DOGEUSDT","NEARUSDT"];
 const decide=i=>i.kind==="none"?{status:"NO_OPPORTUNITY",executionAuthorized:false}:i.kind==="invalid"?{status:"INVALID",executionAuthorized:false}:{status:"RESEARCH_OPPORTUNITY",executionAuthorized:false,neutral:i.kind!=="recovery",reserveUntil:i.t+3*D,features:{shock:i.kind==="short"?-.1:.1},directions:i.kind==="recovery"?{original:-1,candidate:-1,alwaysContinuation:1,neutralContinuation:-1,cash:0}:i.kind==="short"?{original:0,candidate:-1,alwaysContinuation:-1,neutralContinuation:-1,cash:0}:i.kind==="wait"?{original:0,candidate:0,alwaysContinuation:1,neutralContinuation:1,cash:0}:{original:0,candidate:1,alwaysContinuation:1,neutralContinuation:1,cash:0}};
 function fixture(){const a=[];for(let t=start;t+3*D<end;t+=D)for(const symbol of syms){const kind=t===start?symbol==="BCHUSDT"?"long":symbol==="DOGEUSDT"?"short":"wait":t===start+D?"long":"none";const times=Array.from({length:9},(_,i)=>t+(i+1)*D/3);a.push({input:{symbol,t,kind},economics:{symbol,entryOpenTime:t,exitOpenTime:t+3*D,entryOpen:100,exitOpen:symbol==="DOGEUSDT"?90:110,expectedSettlementTimes:times,funding:times.map(x=>({symbol,t:x,rate:.001,mark:100})),priceReceipt:"synthetic",scheduleReceipt:"synthetic",fundingReceipt:"synthetic"}});}return a;}
 const run=a=>evaluateLedger(a,start,end,decide),near=(a,b)=>Math.abs(a-b)<1e-8,tests=[];
 const pass=(name,f)=>{if(!f())throw Error(name);tests.push({name,passed:true});};
 const r=run(fixture()),long=r.events.find(e=>e.symbol==="BCHUSDT"),short=r.events.find(e=>e.symbol==="DOGEUSDT"),wait=r.events.find(e=>e.symbol==="NEARUSDT");
 pass("long gross funding exit fee",()=>near(long.outcomes[25].candidate.netBps,857.5)&&near(long.outcomes[25].candidate.fundingBps,-90)&&near(long.outcomes[25].candidate.costBps,52.5));
 pass("short gross funding exit fee",()=>near(short.outcomes[25].candidate.netBps,1042.5)&&near(short.outcomes[25].candidate.fundingBps,90));
 pass("10 bps side",()=>near(long.outcomes[10].candidate.netBps,889));
 pass("cash and WAIT zero",()=>[10,25].every(b=>wait.outcomes[b].candidate.netBps===0&&r.events.every(e=>e.outcomes[b].cash.netBps===0)));
 pass("WAIT reserves and suppresses next day",()=>r.counts.opportunities===3&&r.counts.reserved===6&&r.counts.noOpportunity===3);
 pass("overlap cluster",()=>r.scenarios[1].neutral.clusters===1);
 pass("sample gate remains closed",()=>!r.numericGatesPassed&&!r.executionAuthorized&&!r.externalSourcesVerified);
 pass("equal opportunity denominator",()=>near(r.scenarios[1].neutral.policies.candidate.netBps,(857.5+1042.5)/3));
 pass("paired neutral control",()=>near(r.scenarios[1].neutral.deltaNeutralContinuationBps,-857.5/3));
 pass("three best insufficient",()=>r.scenarios[1].neutral.withoutBest3Bps===null);
 pass("input ordering invariant",()=>JSON.stringify(run(fixture().reverse()))===JSON.stringify(r));
 for(const [name,mut] of [["duplicate day",a=>a[1]=a[0]],["missing day",a=>a.pop()],["bad input",a=>a[0].input.kind="invalid"],["missing settlement",a=>a[0].economics.funding.pop()],["unverified missing receipt",a=>a[0].economics.scheduleReceipt=""],["wrong funding symbol",a=>a[0].economics.funding[0].symbol="BTCUSDT"],["missing mark",a=>a[0].economics.funding[0].mark=null],["entry funding excluded",a=>{a[0].economics.expectedSettlementTimes[0]=start;a[0].economics.funding[0].t=start}],["duplicate settlement",a=>{a[0].economics.expectedSettlementTimes[1]=a[0].economics.expectedSettlementTimes[0];a[0].economics.funding[1].t=a[0].economics.funding[0].t}],["incorrect exit time",a=>a[0].economics.exitOpenTime++],["nonpositive price",a=>a[0].economics.exitOpen=0]]){
  pass(name,()=>{const a=fixture();mut(a);try{run(a);return false}catch{return true}});
 }
 return tests;
}
