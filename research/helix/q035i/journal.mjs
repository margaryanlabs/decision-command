// Q035I local decision custody prototype. No network, scheduler or trading.
import {createHash,randomUUID} from 'node:crypto';
import {openSync,closeSync,fsyncSync,writeFileSync,readFileSync,readdirSync,linkSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {admission} from '../q035c/admission.mjs';
const D=86400000,S=['BCHUSDT','DOGEUSDT','NEARUSDT'];
const START=Date.UTC(2026,11,1),END=Date.UTC(2027,5,1),N=(END-START)/D-3;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const check=(v,m)=>{if(!v)throw Error(m)};
const name=i=>String(i).padStart(6,'0')+'.json';
const anchor=hash({schema:'Q035I-local-v1',start:START,end:END,admissionBlob:'6fb79220b8e15dae0cd2273435cd4dcd8d0f83db'});
function derive(body,reserve){
 const t=START+body.index*D;
 check(body.t===t&&Number.isSafeInteger(body.recordedAt)&&Array.isArray(body.rows)&&body.rows.length===3,'DAY');
 return S.map((symbol,i)=>{
  const r=body.rows[i];check(r?.symbol===symbol,'SYMBOL');
  if(r.status==='MISSED'||r.status==='FAILED'){
   check(r.input===null&&typeof r.reason==='string'&&r.reason.trim()&&body.recordedAt>=t-D&&(r.status!=='MISSED'||body.recordedAt>=t),'FAILURE');
   return {symbol,status:r.status,decision:null};
  }
  check(r.status==='INPUT'&&body.recordedAt>=t-D&&body.recordedAt<t&&r.input?.symbol===symbol&&r.input.t===t,'DECISION_TIME');
  const d=admission(r.input);check(d.status!=='INVALID'&&d.executionAuthorized===false,'INPUT');
  if(t<(reserve.get(symbol)||0))return {symbol,status:'OVERLAP',decision:null};
  if(d.status==='RESEARCH_OPPORTUNITY')reserve.set(symbol,d.reserveUntil);
  return {symbol,status:d.status,decision:d};
 });
}
export function verify(dir,checkpoint=null){
 const files=readdirSync(dir).filter(x=>/^\d{6}\.json$/.test(x)).sort(),reserve=new Map();let head=anchor,recorded=0,failures=0;
 check(files.length<=N,'LENGTH');
 for(let i=0;i<files.length;i++){
  check(files[i]===name(i),'GAP');const e=JSON.parse(readFileSync(join(dir,files[i]),'utf8'));
  const {entryHash,...body}=e;
  check(body.index===i&&body.previousHash===head&&body.recordedAt>=recorded&&hash(body)===entryHash,'CHAIN');
  const decisions=derive(body,reserve);check(JSON.stringify(decisions)===JSON.stringify(body.decisions),'REPLAY');
  failures+=decisions.filter(x=>['FAILED','MISSED'].includes(x.status)).length;head=entryHash;recorded=body.recordedAt;
  if(checkpoint?.count===i+1)check(checkpoint.head===head,'CHECKPOINT');
 }
 if(checkpoint){check(Number.isSafeInteger(checkpoint.count)&&checkpoint.count>=0&&checkpoint.count<=files.length,'TRUNCATION');if(checkpoint.count===0)check(checkpoint.head===anchor,'CHECKPOINT');}
 return {count:files.length,head,failures,lastRecordedAt:recorded,reserve:Object.fromEntries(reserve),plannedDays:N,externallyTimestamped:false,executionAuthorized:false,holdoutActivated:false};
}
export function appendSynthetic(dir,rows,recordedAt){
 const v=verify(dir);check(v.count<N&&recordedAt>=v.lastRecordedAt,'APPEND');
 const body={index:v.count,t:START+v.count*D,recordedAt,previousHash:v.head,rows};
 body.decisions=derive(body,new Map(Object.entries(v.reserve)));
 const entry={...body,entryHash:hash(body)},tmp=join(dir,'.tmp-'+randomUUID()),dst=join(dir,name(v.count));
 let fd;try{fd=openSync(tmp,'wx',0o600);writeFileSync(fd,JSON.stringify(entry)+'\n');fsyncSync(fd);closeSync(fd);fd=undefined;linkSync(tmp,dst);const dfd=openSync(dir,'r');try{fsyncSync(dfd)}finally{closeSync(dfd)}}finally{if(fd!==undefined)closeSync(fd);try{unlinkSync(tmp)}catch(e){if(e.code!=='ENOENT')throw e}}
 return verify(dir,{count:v.count+1,head:entry.entryHash});
}
