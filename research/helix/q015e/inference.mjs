import {createHash} from 'node:crypto';
import {verifyLedger} from '../q012f/ledger.mjs';
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
export function recomputeEvent(e){
 const pos=x=>Number.isFinite(x)&&x>0,close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-7;
 if(!e||e.status!=='QUOTE_PROXY'||![1,-1].includes(e.side)||![e.entryPrice,e.exitPrice,e.qty].every(pos)||!close(e.entryPrice*e.qty,100)||!Array.isArray(e.costs)||e.costs.length!==2)return null;
 const gross=e.side*e.qty*(e.exitPrice-e.entryPrice),turnover=e.qty*(e.entryPrice+e.exitPrice),net=[5,10].map(bps=>(gross-turnover*bps/10000)*100);
 if(!close(e.grossBps,gross*100)||e.costs.some((c,i)=>c?.bps!==[5,10][i]||!close(c.netBps,net[i])))return null;
 return {base:net[0],stress:net[1]};
}
export function dailyInterval(values){
 const n=values?.length,blockDays=7,replicates=10000,seed=20261128,familySize=6,alpha=.05/familySize;
 if(!Array.isArray(values)||n<90||n>365||!values.every(Number.isFinite))return null;
 if(values.every(x=>x===values[0]))return null;
 const mean=values.reduce((a,b)=>a+b,0)/n;
 const full=Math.floor(n/blockDays),tail=n%blockDays;
 const sums=Array.from({length:n},(_,i)=>Array.from({length:blockDays},(_,j)=>values[(i+j)%n]).reduce((a,b)=>a+b,0));
 const tails=Array.from({length:n},(_,i)=>Array.from({length:tail},(_,j)=>values[(i+j)%n]).reduce((a,b)=>a+b,0));
 let state=seed;const draw=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return Math.floor(state/4294967296*n);};
 const means=Array.from({length:replicates},()=>{let s=0;for(let k=0;k<full;k++)s+=sums[draw()];if(tail)s+=tails[draw()];return s/n;});
 if(!Number.isFinite(mean)||!means.every(Number.isFinite))return null;
 means.sort((a,b)=>a-b);
 return {classification:'DESCRIPTIVE_BLOCK_BOOTSTRAP_ONLY',days:n,blockDays,replicates,seed,familySize,alpha,meanDailyBps:mean,adjustedLowerDailyBps:means[Math.floor(alpha*(replicates-1))]};
}
export function prepareIndependentReview(plan,entries,asOf){
 const out=(reason,extra={})=>({classification:'UNVERIFIED_PROSPECTIVE_REVIEW_PREPARATION',status:'WAIT',reason,sourceVerified:false,independentValidation:false,actualCostsVerified:false,drawdownVerified:false,probability:null,selectedStrategy:null,paperAuthorized:false,liveAuthorized:false,...extra});
 try{
 const ledger=verifyLedger(plan,entries,hash,asOf);
 if(ledger.reason!=='EXTERNAL_INDEPENDENT_REVIEW_REQUIRED')return out(ledger.reason);
 const base=[],stress=[];let count=0;
 for(let i=0;i<entries.length;i++){
  let b=0,s=0;const events=entries[i].capture.events;
  for(const e of events){const r=recomputeEvent(e);if(!r)return out('EVENT_ARITHMETIC_VETO');b+=r.base;s+=r.stress;count++;}
  if(![b,s].every(Number.isFinite)||Math.abs(b-ledger.daily[i].baseNetBps)>1e-7||Math.abs(s-ledger.daily[i].stressNetBps)>1e-7||events.length!==ledger.daily[i].events)return out('DAILY_RECONCILIATION_VETO');
  base.push(b);stress.push(s);
 }
 if(count!==ledger.completedEvents)return out('EVENT_COUNT_VETO');
 const b=dailyInterval(base),s=dailyInterval(stress);
 if(!b||!s)return out('DEGENERATE_OR_INVALID_INFERENCE');
 const clears=b.meanDailyBps>0&&s.meanDailyBps>0&&s.adjustedLowerDailyBps>0;
 return out(clears?'DIAGNOSTIC_CLEARS_EXTERNAL_REVIEW_REQUIRED':'ECONOMIC_OR_INFERENCE_VETO',{diagnosticClears:clears,completedEvents:count,zeroEventDays:ledger.daily.filter(d=>d.events===0).length,planHash:ledger.planHash,headHash:ledger.headHash,base:b,stress:s});
 }catch{return out('REVIEW_PREPARATION_EXCEPTION');}
}
