// Q035A: retrospective matched-opportunity diagnostic; never executes orders.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
function diagnose(a){
 const assert=(ok,why)=>{if(!ok)throw Error(why)},sum=x=>x.reduce((s,v)=>s+v,0),avg=x=>x.length?sum(x)/x.length:null;
 const D=86400000, symbols=["BCHUSDT","DOGEUSDT","NEARUSDT"], years=[2024,2025,2026];
 assert(a.classification==="EXPLORATORY_POST_SELECTION_ONLY"&&a.windows.length===24,"archive");
 const expected=new Map(),groups=[];
 for(const clock of ["t","n"])for(const bps of [10,25]){
  const ws=a.windows.filter(w=>w.clock===clock&&w.bps===bps);
  assert(ws.length===6&&new Set(ws.map(w=>w.year+"/"+w.id)).size===6,"windows");
  const events=[],keys=new Set();
  for(const w of ws)for(const e of w.events){
   const key=e.symbol+"/"+e.t;
   assert(symbols.includes(e.symbol)&&Number.isSafeInteger(e.t)&&e.t%D===0&&e.exit===e.t+3*D&&e.latestContextOpen===e.t-3*D&&!keys.has(key),"event identity/timing");
   assert([e.shock,e.btcReturn,e.continuationBps,e.recoveryBps].every(Number.isFinite)&&e.shock!==0,"finite");
   const choice=Math.abs(e.btcReturn)<.05?"WAIT":Math.sign(e.shock)===Math.sign(e.btcReturn)?"continuation":"recovery";
   assert(e.choice===choice,"choice");
   assert(choice==="WAIT"?e.netBps===null:Number.isFinite(e.netBps)&&Math.abs(e.netBps-e[choice+"Bps"])<1e-8,"net mismatch");
   keys.add(key);
   const signature=JSON.stringify([w.year,w.id,e.exit,e.shock,e.btcReturn,e.choice]);
   if(clock==="t"&&bps===10)expected.set(key,signature);else assert(expected.get(key)===signature,"scenario mismatch");
   events.push({...e,year:w.year,window:w.id});
  }
  assert(keys.size===67&&a.distinctOpportunityKeys===67,"coverage");
  for(const year of ["all",...years]) {
   const es=events.filter(e=>year==="all"||e.year===year),act=es.filter(e=>e.choice!=="WAIT"),wait=es.filter(e=>e.choice==="WAIT"),rec=act.filter(e=>e.choice==="recovery");
   const adaptive=act.map(e=>e.netBps),d=act.map(e=>e.netBps-e.continuationBps);
   const remove=(values,n)=>values.length>n?avg([...values].sort((x,y)=>y-x).slice(n)):null;
   groups.push({clock,bps,year,opportunities:es.length,active:act.length,wait:wait.length,recoveryChosen:rec.length,adaptiveMeanBps:avg(adaptive),matchedContinuationMeanBps:avg(act.map(e=>e.continuationBps)),matchedRecoveryMeanBps:avg(act.map(e=>e.recoveryBps)),directionDeltaMeanBps:avg(d),directionDeltaSumBps:sum(d),directionDeltaWithoutBest1Bps:remove(d,1),directionDeltaWithoutBest3Bps:remove(d,3),recoveryChoiceDeltaMeanBps:avg(rec.map(e=>e.netBps-e.continuationBps)),waitAvoidedContinuationSumBps:-sum(wait.map(e=>e.continuationBps)),waitAvoidedRecoverySumBps:-sum(wait.map(e=>e.recoveryBps)),adaptivePerOpportunityBps:sum(adaptive)/es.length,alwaysContinuationPerOpportunityBps:avg(es.map(e=>e.continuationBps))});
  }
 }
 return {classification:"Q035A_EXPLORATORY_ARCHIVE_DIAGNOSTIC_ONLY",sourceBlob:"126c04c59ee16a6f7b3aaa973b1e6fa8675188c0",uniqueOpportunities:67,scenarioCount:4,groups,paperAuthorized:false,liveAuthorized:false,limitations:["All archived events previously observed; no independent alpha claim.","Event-level basis points are not portfolio returns; no compounding or risk metrics.","Scenarios reuse identical events; never pool scenario samples.","2023 excluded due to missing actual funding marks.","Does not reproduce Q033. No parameter changes."]};
}
const bytes=readFileSync(process.argv[2]||'docs/helix/HELIX_Q021B_REGIME_ATTRIBUTION_RESULTS_20261129.json');
const sha=createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
if(sha!=='126c04c59ee16a6f7b3aaa973b1e6fa8675188c0')throw Error('SOURCE_BLOB');
console.log(JSON.stringify(diagnose(JSON.parse(bytes.toString('utf8'))),null,2));
