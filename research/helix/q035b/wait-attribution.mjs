// Q035B: archived event attribution, offline research only.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function analyze(a){
 const ok=(x,m)=>{if(!x)throw Error(m)},sum=(a,f)=>a.reduce((s,e)=>s+f(e),0),mean=(a,f)=>a.length?sum(a,f)/a.length:null,D=86400000;
 ok(a.classification==="EXPLORATORY_POST_SELECTION_ONLY"&&a.windows.length===24,"archive");
 const sigs=new Map(),reports=[];
 function stats(es){
  const base=e=>e.continuationBps,wait=e=>e.choice==="WAIT"?-base(e):0,dir=e=>e.choice==="recovery"?e.recoveryBps-base(e):0,actual=e=>e.choice==="WAIT"?0:e.netBps,delta=e=>actual(e)-base(e);
  const totals={baseline:sum(es,base),wait:sum(es,wait),direction:sum(es,dir),adaptive:sum(es,actual),combined:sum(es,delta)};
  ok(Math.abs(totals.baseline+totals.wait+totals.direction-totals.adaptive)<1e-7,"decomposition");
  return {n:es.length,waitN:es.filter(e=>e.choice==="WAIT").length,recoveryN:es.filter(e=>e.choice==="recovery").length,totals,perOpportunity:Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,es.length?v/es.length:null])),waitAvoidedLosses:es.filter(e=>e.choice==="WAIT"&&base(e)<0).length,waitMissedWinners:es.filter(e=>e.choice==="WAIT"&&base(e)>0).length};
 }
 function clusters(es){
  const c=[];for(const e of [...es].sort((x,y)=>x.t-y.t||x.exit-y.exit||x.symbol.localeCompare(y.symbol))){
   let g=c[c.length-1];if(!g||e.t>=g.end){g={start:e.t,end:e.exit,events:[]};c.push(g);}g.end=Math.max(g.end,e.exit);g.events.push(e);
  }return c;
 }
 for(const clock of ["t","n"])for(const bps of [10,25]){
  const windows=a.windows.filter(w=>w.clock===clock&&w.bps===bps),keys=new Set(),es=[];
  ok(windows.length===6&&new Set(windows.map(w=>w.year+"/"+w.id)).size===6,"windows");
  for(const w of windows)for(const e of w.events){
   const key=e.symbol+"/"+e.t;ok(!keys.has(key)&&["BCHUSDT","DOGEUSDT","NEARUSDT"].includes(e.symbol)&&Number.isSafeInteger(e.t)&&e.t%D===0&&e.exit===e.t+3*D&&e.latestContextOpen===e.t-3*D,"identity");
   ok([e.shock,e.btcReturn,e.continuationBps,e.recoveryBps].every(Number.isFinite)&&e.shock!==0,"finite");
   const choice=Math.abs(e.btcReturn)<.05?"WAIT":Math.sign(e.btcReturn)===Math.sign(e.shock)?"continuation":"recovery";
   ok(e.choice===choice&&(choice==="WAIT"?e.netBps===null:Number.isFinite(e.netBps)&&Math.abs(e.netBps-e[choice+"Bps"])<1e-8),"choice/net");
   keys.add(key);const sig=JSON.stringify([w.year,w.id,e.exit,e.shock,e.btcReturn,e.choice]);if(clock==="t"&&bps===10)sigs.set(key,sig);else ok(sigs.get(key)===sig,"scenario");
   es.push({...e,year:w.year,window:w.id});
  }
  ok(keys.size===67&&a.distinctOpportunityKeys===67,"coverage");
  const cs=clusters(es),clusterStats=cs.map(c=>({start:c.start,end:c.end,...stats(c.events)}));
  const ranked=[...cs].sort((x,y)=>stats(y.events).totals.combined-stats(x.events).totals.combined||x.start-y.start);
  const stress=[1,3].map(n=>{const removed=new Set(ranked.slice(0,n).flatMap(c=>c.events));return {removedClusters:n,removedEvents:removed.size,remaining:stats(es.filter(e=>!removed.has(e)))}});
  reports.push({clock,bps,all:stats(es),years:[2024,2025,2026].map(year=>({year,...stats(es.filter(e=>e.year===year))})),symbols:["BCHUSDT","DOGEUSDT","NEARUSDT"].map(symbol=>({symbol,...stats(es.filter(e=>e.symbol===symbol))})),leaveOneSymbolOut:["BCHUSDT","DOGEUSDT","NEARUSDT"].map(symbol=>({removed:symbol,...stats(es.filter(e=>e.symbol!==symbol))})),clusterCount:cs.length,clusterStats,stress});
 }
 return {classification:"Q035B_RETROSPECTIVE_ATTRIBUTION_ONLY",uniqueOpportunities:67,scenarioCount:4,reports,limitations:["Already observed archived opportunities; no independent alpha claim.","Equal nominal event attribution, not portfolio P&L, no capital compounding or execution model.","Overlap clusters are connected half-open holding intervals, not independent observations or confidence intervals.","WAIT contribution is relative to always-continuation only; this is not causal or a parameter optimization.","2023 excluded due to missing exact funding marks; Q033 remains unrecovered."],paperAuthorized:false,liveAuthorized:false};
}
const bytes=readFileSync(process.argv[2]||'docs/helix/HELIX_Q021B_REGIME_ATTRIBUTION_RESULTS_20261129.json');
if(createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')!=='126c04c59ee16a6f7b3aaa973b1e6fa8675188c0')throw Error('SOURCE_BLOB');
console.log(JSON.stringify(analyze(JSON.parse(bytes.toString('utf8'))),null,2));
