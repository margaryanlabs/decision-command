// Q043B: independent integrity gate for Q010F artifacts. No orders or alpha admission.
import {createHash} from 'node:crypto';
import {openSync,readSync,closeSync,fstatSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const MAX=64*1024*1024;
const sha=b=>createHash('sha256').update(b).digest('hex');
const clock=x=>Number.isSafeInteger(x)&&x>0;
export function verify(raw,m,replay){
 const fail=reason=>({status:'REJECTED',reason,paperAuthorized:false,liveAuthorized:false});
 try{
  if(!Buffer.isBuffer(raw)||raw.length===0||raw.length>MAX||!m||m.schema!=='helix.forward-observation.v1'||!['BTCUSDT','ETHUSDT','SOLUSDT'].includes(m.symbol)||typeof m.session!=='string'||!m.session)return fail('FORMAT');
  if(m.eligible!==true||m.classification!=='FORWARD_OBSERVATION_CANDIDATE'||m.reason!=='DURATION_LIMIT'||m.bothSocketsOpened!==true||m.paperAuthorized!==false||m.liveAuthorized!==false||m.replayStatus!=='RESEARCH_ONLY')return fail('MANIFEST_GATE');
  if(m.bytes!==raw.length||m.bytesWritten!==raw.length||m.sha256!==sha(raw))return fail('DIGEST_OR_SIZE');
  if(!clock(m.startedAt)||!clock(m.endedAt)||m.endedAt-m.startedAt<1000||m.endedAt-m.startedAt>301000)return fail('CLOCK');
  const s=raw.toString('utf8');if(!s.endsWith('\n')||/[^\x00-\x7f]/.test(s))return fail('ENCODING');
  const lines=s.slice(0,-1).split('\n');if(lines.length!==m.count||lines.length>20000)return fail('COUNT');
  const records=lines.map(x=>JSON.parse(x));let last=m.startedAt,snap=0;const tail={};
  for(const r of records){
   if(!r||r.symbol!==m.symbol||r.session!==m.session||!clock(r.receivedAt)||r.receivedAt<last||r.receivedAt>m.endedAt||!r.data||typeof r.data!=='object')return fail('RECORD_IDENTITY_OR_CLOCK');
   last=r.receivedAt;if(r.kind==='snapshot'){if(last-m.startedAt>10000)return fail('SNAPSHOT_LATE');snap++;continue;}
   if(!['depth','aggTrade'].includes(r.kind)||r.data.s!==m.symbol||r.data.st!==1||r.data.e!==(r.kind==='depth'?'depthUpdate':'aggTrade'))return fail('STREAM_IDENTITY');
   if(last-(tail[r.kind]??m.startedAt)>10000)return fail('STREAM_GAP');tail[r.kind]=last;
  }
  if(snap!==1||records[0].receivedAt!==m.firstAt||last!==m.lastAt||['depth','aggTrade'].some(k=>!tail[k]||m.endedAt-tail[k]>10000))return fail('COVERAGE');
  if(typeof replay!=='function')return fail('REPLAY_UNAVAILABLE');
  const a=replay(lines.map(x=>JSON.parse(x)),m.symbol);
  const b=replay(records,m.symbol);
  if(a?.status!=='RESEARCH_ONLY'||b?.status!=='RESEARCH_ONLY'||JSON.stringify(a)!==JSON.stringify(b))return fail('REPLAY_INTEGRITY');
  return {status:'INTEGRITY_PASS_RESEARCH_ONLY',sha256:m.sha256,count:records.length,sourceAuthenticityProven:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
 }catch{return fail('PARSE_OR_REPLAY_ERROR');}
}
function bounded(path,max){const fd=openSync(path,'r');try{const st=fstatSync(fd);if(!st.isFile()||st.size<1||st.size>max)throw Error('FILE_SIZE');const b=Buffer.alloc(st.size);let n=0;while(n<b.length){const k=readSync(fd,b,n,b.length-n,null);if(!k)throw Error('SHORT_READ');n+=k;}if(readSync(fd,Buffer.alloc(1),0,1,null))throw Error('FILE_GREW');return b;}finally{closeSync(fd);}}
function selfTest(){
 const sym='BTCUSDT',session='fixture',start=10000,end=12000;
 const row=(kind,t,e)=>({kind,symbol:sym,session,receivedAt:t,data:kind==='snapshot'?{}:{s:sym,st:1,e}});
 const rows=[row('snapshot',10001),row('depth',10002,'depthUpdate'),row('aggTrade',11000,'aggTrade')];
 const pack=rs=>{const raw=Buffer.from(rs.map(r=>JSON.stringify(r)).join('\n')+'\n');return [raw,{schema:'helix.forward-observation.v1',symbol:sym,session,eligible:true,classification:'FORWARD_OBSERVATION_CANDIDATE',reason:'DURATION_LIMIT',bothSocketsOpened:true,paperAuthorized:false,liveAuthorized:false,replayStatus:'RESEARCH_ONLY',bytes:raw.length,bytesWritten:raw.length,sha256:sha(raw),startedAt:start,endedAt:end,firstAt:rs[0].receivedAt,lastAt:rs.at(-1).receivedAt,count:rs.length}];};
 const [raw,m]=pack(rows),rp=()=>({status:'RESEARCH_ONLY'}),check=(r,mm,fn,reason)=>assert.equal(verify(r,mm,fn).reason,reason);
 assert.equal(verify(raw,m,rp).status,'INTEGRITY_PASS_RESEARCH_ONLY');
 check(raw,{...m,sha256:'x'},rp,'DIGEST_OR_SIZE');check(raw,{...m,eligible:false},rp,'MANIFEST_GATE');check(raw,{...m,liveAuthorized:true},rp,'MANIFEST_GATE');check(raw,{...m,count:4},rp,'COUNT');check(raw,{...m,endedAt:start},rp,'CLOCK');check(raw,m,null,'REPLAY_UNAVAILABLE');check(raw,m,()=>({status:'REJECTED'}),'REPLAY_INTEGRITY');let n=0;check(raw,m,()=>({status:'RESEARCH_ONLY',n:n++}),'REPLAY_INTEGRITY');
 const [r2,m2]=pack(rows.map((r,i)=>i===2?{...r,session:'other'}:r));check(r2,m2,rp,'RECORD_IDENTITY_OR_CLOCK');const [r3,m3]=pack(rows.slice(0,2));check(r3,m3,rp,'COVERAGE');const [r4,m4]=pack(rows.map((r,i)=>i===2?{...r,data:{...r.data,st:2}}:r));check(r4,m4,rp,'STREAM_IDENTITY');
 const [r5,m5]=pack([row('snapshot',10001),row('depth',20001,'depthUpdate'),row('aggTrade',20002,'aggTrade')]);check(r5,{...m5,endedAt:21000},rp,'STREAM_GAP');
 const [r6,m6]=pack([row('snapshot',20001),row('depth',20002,'depthUpdate'),row('aggTrade',20003,'aggTrade')]);check(r6,{...m6,endedAt:21000},rp,'SNAPSHOT_LATE');
 const [r7,m7]=pack([row('snapshot',10001),row('depth',10002,'depthUpdate'),row('aggTrade',11000,'aggTrade'),row('depth',21003,'depthUpdate')]);check(r7,{...m7,endedAt:22000},rp,'STREAM_GAP');
 console.log('15/15 synthetic verifier checks PASS; no real market capture or native replay proven');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){if(process.argv[2]==='--self-test')selfTest();else{try{const p=process.argv[2];if(!p)throw Error('Usage: node verify.mjs tape.jsonl');const {replaySession}=await import('../q010e/replay.mjs');const result=verify(bounded(p,MAX),JSON.parse(bounded(p+'.manifest.json',1024*1024)),replaySession);console.log(JSON.stringify(result));if(result.status!=='INTEGRITY_PASS_RESEARCH_ONLY')process.exitCode=2;}catch(e){console.error(String(e));process.exitCode=2;}}}
