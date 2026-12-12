// Q043B: one explicit bounded public-data run; never authorizes trading.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const base=fileURLToPath(new URL('../',import.meta.url));
const pins={
 'q010f/capture.mjs':'96179e4998a4b7af361ae1a549baf2e1fda2b1e2',
 'q010f/observation.mjs':'42d53d9c387cb7c63a3856cb3ad78983b9e0b647',
 'q010f/completion.mjs':'c8463996f625b8207549f98a4977580e5663e057',
 'q010c/depth-sync.mjs':'636cd7b49db1c83afeca5496da4db3d7b516c850',
 'q010d/fusion.mjs':'d5dfcedac7a56190b61617d272034c8e4ca4a76b',
 'q010e/replay.mjs':'b2f965b1a40c8ae346feec217b95b88faccc6fd5',
 'q043b/verify.mjs':'aa32a520585fadf8fb296c682a32313e09cb3195',
 'q043b/replay-integration.test.mjs':'360b3fbe6f3cd715e2a5b05a79d9bf88c1a54259'
};
const blob=b=>createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
function classify(c,v){
 if(c?.status!==0||c.error||c.signal)return 'CAPTURE_BLOCKED';
 if(v?.status!==0||v.error||v.signal)return 'VERIFICATION_BLOCKED';
 try{const j=JSON.parse(v.stdout);return j.status==='INTEGRITY_PASS_RESEARCH_ONLY'&&j.sourceAuthenticityProven===false&&j.alphaAuthorized===false&&j.paperAuthorized===false&&j.liveAuthorized===false&&Number.isSafeInteger(j.count)&&j.count>0&&/^[a-f0-9]{64}$/.test(j.sha256)?'INTEGRITY_PASS_RESEARCH_ONLY':'VERIFICATION_BLOCKED';}catch{return 'VERIFICATION_BLOCKED';}
}
function config(symbol,seconds){return ['BTCUSDT','ETHUSDT','SOLUSDT'].includes(symbol)&&Number.isInteger(seconds)&&seconds>=15&&seconds<=300;}
function selfTest(){const ok={status:0,stdout:JSON.stringify({status:'INTEGRITY_PASS_RESEARCH_ONLY',sourceAuthenticityProven:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,count:1,sha256:'a'.repeat(64)})};assert.equal(classify(ok,ok),'INTEGRITY_PASS_RESEARCH_ONLY');assert.equal(classify({status:2},ok),'CAPTURE_BLOCKED');assert.equal(classify({status:null,signal:'SIGKILL'},ok),'CAPTURE_BLOCKED');assert.equal(classify(ok,null),'VERIFICATION_BLOCKED');assert.equal(classify(ok,{status:0,stdout:'{}'}),'VERIFICATION_BLOCKED');assert.equal(classify(ok,{status:0,stdout:ok.stdout.replace('"liveAuthorized":false','"liveAuthorized":true')}),'VERIFICATION_BLOCKED');assert.equal(config('BTCUSDT',15),true);assert.equal(config('BTCUSDT',301),false);assert.equal(config('BNBUSDT',15),false);console.log('9/9 runner checks PASS (synthetic control flow only)');}
if(process.argv[2]==='--self-test'){selfTest();}else{
 const [symbol,raw,root]=process.argv.slice(2),seconds=Number(raw);if(!config(symbol,seconds)||!root||typeof WebSocket!=='function')throw Error('Usage: node run-capture.mjs BTCUSDT 30 existing-output-directory (Node >=22.4)');
 const dir=mkdtempSync(join(resolve(root),'helix-q043b-')),tape=join(dir,'tape.jsonl');
 const receipt={schema:'helix.q043b.runner.v1',symbol,seconds,node:process.version,startedAt:new Date().toISOString(),pins,stage:'PREFLIGHT_BLOCKED',sourceAuthenticityProven:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
 const run=(script,args,timeout)=>spawnSync(process.execPath,[join(base,script),...args],{timeout,killSignal:'SIGKILL',encoding:'utf8',maxBuffer:2*1024*1024});
 const summary=r=>({status:r.status,signal:r.signal,error:r.error?.code??null});
 try{
 for(const [p,h] of Object.entries(pins))if(blob(readFileSync(join(base,p)))!==h)throw Error('PIN_MISMATCH:'+p);
 for(const [p,args] of [['q043b/verify.mjs',['--self-test']],['q043b/replay-integration.test.mjs',[]]]){const r=run(p,args,20000);if(r.status!==0||r.error||r.signal)throw Error('REGRESSION_FAILED:'+p);}
 receipt.stage='CAPTURE_BLOCKED';const c=run('q010f/capture.mjs',[symbol,String(seconds),tape],seconds*1000+15000);receipt.capture=summary(c);
 if(c.status===0&&!c.error&&!c.signal){const v=run('q043b/verify.mjs',[tape],30000);receipt.verification=summary(v);receipt.stage=classify(c,v);if(receipt.stage==='INTEGRITY_PASS_RESEARCH_ONLY')receipt.integrity=JSON.parse(v.stdout);}
 }catch(e){receipt.error=String(e.message??e);}
 receipt.endedAt=new Date().toISOString();writeFileSync(join(dir,'runner-receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify({directory:dir,...receipt}));if(receipt.stage!=='INTEGRITY_PASS_RESEARCH_ONLY')process.exitCode=2;
}
