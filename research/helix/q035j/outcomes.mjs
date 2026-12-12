// Q035J offline audit: no scheduler, network, custody or execution authority.
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync,readdirSync,openSync,closeSync,writeFileSync,fsyncSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {verify} from '../q035i/journal.mjs';
const D=86400000,T=Date.UTC(2026,11,1),E=Date.UTC(2027,5,1),N=(E-T)/D-3;
const P=['original','candidate','alwaysContinuation','neutralContinuation','cash'];
const ok=(x,m)=>{if(!x)throw Error(m)},hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const hex=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x),num=x=>typeof x==='number'&&Number.isFinite(x),pos=x=>num(x)&&x>0;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k.split(',').sort().join(',');
const name=i=>String(i).padStart(6,'0')+'.json';
const anchor=hash({schema:'Q035J-outcomes-v1',start:T,end:E,decisionBlob:'652dc9808e808507791d0b032d32f40d03d537ab'});
export function audit(decisionDir,outcomeDir,asOf,checkpoints={}){
 return inspect(decisionDir,outcomeDir,asOf,checkpoints,null);
}
function inspect(decisionDir,outcomeDir,asOf,checkpoints,pending){
 ok(Number.isSafeInteger(asOf)&&asOf>=T-D,'AS_OF');
 const v=verify(decisionDir,checkpoints.decision||null),history=new Map(),events=[];
 for(let i=0;i<v.count;i++){
  const e=JSON.parse(readFileSync(join(decisionDir,name(i)),'utf8'));
  ok(keys(e,'index,t,recordedAt,previousHash,rows,decisions,entryHash')&&e.recordedAt<=asOf,'DECISION_SCHEMA_OR_TIME');
  e.rows.forEach(r=>{
   if(r.status!=='INPUT'){ok(keys(r,'symbol,status,input,reason'),'FAILURE_SCHEMA');return;}
   ok(keys(r,'symbol,status,input')&&keys(r.input,'symbol,contextSymbol,t,asset,btc'),'INPUT_SCHEMA');
   for(const [symbol,bars] of [[r.symbol,r.input.asset],['BTCUSDT',r.input.btc]])for(const b of bars){
    ok([8,12].includes(b.length)&&b.every(x=>typeof x==='number'&&Number.isFinite(x)||typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x))),'BAR_SCHEMA');
    const k=symbol+'/'+b[0],value=JSON.stringify(b.slice(0,8));ok(!history.has(k)||history.get(k)===value,'CROSS_DAY_HISTORY');history.set(k,value);
   }
  });
  e.decisions.forEach(d=>{if(d.status==='RESEARCH_OPPORTUNITY')events.push({symbol:d.symbol,t:e.t,exit:e.t+3*D,decisionHash:e.entryHash,directions:d.decision.directions});});
 }
 events.sort((a,b)=>a.exit-b.exit||a.symbol.localeCompare(b.symbol));
 const files=readdirSync(outcomeDir).filter(x=>/^\d{6}\.json$/.test(x)).sort();if(pending)files.push(name(files.length));let head=anchor,last=0,failed=0;const results=[];
 ok(files.length<=events.length,'EXCESS_OUTCOMES');
 for(let i=0;i<files.length;i++){
  ok(files[i]===name(i),'OUTCOME_GAP');const e=pending&&i===files.length-1?pending:JSON.parse(readFileSync(join(outcomeDir,files[i]),'utf8')),{entryHash,...b}=e,x=events[i];
  ok(keys(b,'index,previousHash,decisionHash,symbol,t,exit,recordedAt,status,data,reason')&&b.index===i&&b.previousHash===head&&hash(b)===entryHash,'OUTCOME_CHAIN');
  ok(b.decisionHash===x.decisionHash&&b.symbol===x.symbol&&b.t===x.t&&b.exit===x.exit&&Number.isSafeInteger(b.recordedAt)&&b.recordedAt>=Math.max(x.exit,last)&&b.recordedAt<=asOf,'OUTCOME_ID_TIME');
  if(b.status==='SETTLED'){
   const d=b.data;ok(b.reason===null&&b.recordedAt<x.exit+D&&keys(d,'entryOpen,exitOpen,priceHash,scheduleHash,fundingHash,expectedTimes,funding')&&pos(d.entryOpen)&&pos(d.exitOpen)&&[d.priceHash,d.scheduleHash,d.fundingHash].every(hex),'SETTLED_SCHEMA');
   for(const [t,p] of [[x.t,d.entryOpen],[x.exit,d.exitOpen]]){const raw=history.get(x.symbol+'/'+t);if(raw)ok(Number(JSON.parse(raw)[1])===p,'PRICE_HISTORY');}
   ok(Array.isArray(d.expectedTimes)&&Array.isArray(d.funding)&&d.funding.length>0&&d.funding.length===d.expectedTimes.length,'FUNDING_COVERAGE');
   d.funding.forEach((f,j)=>ok(keys(f,'t,rate,mark')&&Number.isSafeInteger(f.t)&&f.t===d.expectedTimes[j]&&f.t>x.t&&f.t<=x.exit&&(!j||f.t>d.funding[j-1].t)&&num(f.rate)&&pos(f.mark),'FUNDING_TIME_MARK'));
   const outcomes={};for(const bps of [10,25]){outcomes[bps]={};for(const p of P){const q=x.directions[p]/d.entryOpen,gross=q*(d.exitOpen-d.entryOpen)*10000,funding=d.funding.reduce((s,f)=>s-q*f.mark*f.rate,0)*10000,cost=Math.abs(q)*(d.entryOpen+d.exitOpen)*bps,net=gross+funding-cost;ok([gross,funding,cost,net].every(num),'NONFINITE');outcomes[bps][p]={gross,funding,cost,net};}}
   results.push({...x,outcomes});
  }else{ok(['FAILED','MISSED'].includes(b.status)&&b.data===null&&typeof b.reason==='string'&&b.reason.trim()&&(b.status!=='MISSED'||b.recordedAt>=x.exit+D),'OUTCOME_FAILURE');failed++;}
  head=entryHash;last=b.recordedAt;if(checkpoints.outcome?.count===i+1)ok(checkpoints.outcome.head===head,'OUTCOME_CHECKPOINT');
 }
 if(checkpoints.outcome){const c=checkpoints.outcome;ok(Number.isSafeInteger(c.count)&&c.count>=0&&c.count<=files.length,'OUTCOME_TRUNCATION');if(c.count===0)ok(c.head===anchor,'OUTCOME_CHECKPOINT');}
 const dueDays=Math.max(0,Math.min(N,Math.floor((asOf-T)/D)+1)),dueOutcomes=events.filter(e=>e.exit+D<=asOf).length;
 return {decision:v,outcome:{count:files.length,head,last,failed},dueDays,dueOutcomes,missingDays:Math.max(0,dueDays-v.count),missingOutcomes:Math.max(0,dueOutcomes-files.length),next:events[files.length]||null,results,completeLocal:dueDays===N&&v.count===N&&files.length===events.length&&asOf>=E&&!v.failures&&!failed,externallyTimestamped:false,externalSourcesVerified:false,holdoutActivated:false,executionAuthorized:false};
}
export function appendSyntheticOutcome(decisionDir,outcomeDir,asOf,receipt){
 const v=audit(decisionDir,outcomeDir,asOf),x=v.next;ok(x&&asOf>=Math.max(x.exit,v.outcome.last),'NOT_DUE');
 const body={index:v.outcome.count,previousHash:v.outcome.head,decisionHash:x.decisionHash,symbol:x.symbol,t:x.t,exit:x.exit,recordedAt:asOf,status:receipt.status,data:receipt.data,reason:receipt.reason};
 // Validate the pending record against the full chain before publication.
 const entry={...body,entryHash:hash(body)},tmp=join(outcomeDir,'.tmp-'+randomUUID()),dst=join(outcomeDir,name(body.index));
 inspect(decisionDir,outcomeDir,asOf,{},entry);
 let fd;try{fd=openSync(tmp,'wx',0o600);writeFileSync(fd,JSON.stringify(entry)+'\n');fsyncSync(fd);closeSync(fd);fd=undefined;linkSync(tmp,dst);const dfd=openSync(outcomeDir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}}finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(tmp)}catch(e){if(e.code!=='ENOENT')throw e}}
 return audit(decisionDir,outcomeDir,asOf,{outcome:{count:body.index+1,head:entry.entryHash}});
}
