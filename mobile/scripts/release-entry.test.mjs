import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {supportedNode} from './release-acceptance-policy.mjs';
const files=['release-acceptance.mjs','release-acceptance-policy.mjs','chart-interaction-plan.mjs','release-profile.mjs','release-lock.mjs'];
function fixture(t){
 const root=mkdtempSync(join(tmpdir(),'veto-acceptance-entry-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const repo=join(root,'repo'),mobile=join(repo,'mobile'),scripts=join(mobile,'scripts');mkdirSync(scripts,{recursive:true});
 for(const file of files)copyFileSync(new URL('./'+file,import.meta.url),join(scripts,file));
 const env={...process.env};for(const key of Object.keys(env))if(key.startsWith('GIT_')||key.startsWith('VITE_MOBILE_'))delete env[key];
 env.GIT_CONFIG_NOSYSTEM='1';env.GIT_CONFIG_GLOBAL=join(root,'git-config');writeFileSync(env.GIT_CONFIG_GLOBAL,'');env.VETO_MOBILE_QA_SCREENSHOTS=join(root,'receipts');
 const git=args=>execFileSync('git',args,{cwd:repo,env,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git(['init','-q']);git(['add','.']);git(['-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','fixture']);const head=git(['rev-parse','HEAD']);
 const run=(patch={})=>{
  const r=spawnSync(process.execPath,[join(scripts,'release-acceptance.mjs')],{cwd:mobile,env:{...env,...patch},encoding:'utf8',timeout:15000});
  assert.equal(r.status,1,r.stderr);assert.equal(r.error,undefined);
  const line=r.stdout.split('\n').find(l=>l.startsWith('MOBILE_COMMERCIAL_ACCEPTANCE '));assert.ok(line,r.stdout);
  const summary=JSON.parse(line.slice('MOBILE_COMMERCIAL_ACCEPTANCE '.length)),receipt=JSON.parse(readFileSync(summary.report,'utf8'));
  assert.equal(summary.machine,'HOLD');assert.equal(receipt.machine,'HOLD');assert.equal(receipt.commercial,'HOLD');assert.deepEqual(receipt.stages,[]);
  assert.ok(Object.values(receipt.manual).every(v=>v==='NOT_TESTED'));
  return receipt;
 };
 return {head,repo,mobile,run,git};
}
test('actual entry refuses a clean fixture lacking the supported runner or reviewed mobile lock',t=>{
 const f=fixture(t),r=f.run();assert.equal(r.commit,f.head);assert.equal(r.profile.scope,'LIMITED_FEATURE_CANDIDATE');
 assert.equal(r.blocker,supportedNode(process.version)?'TRACKED_MOBILE_LOCK_REQUIRED':'NODE_22_21_1_OR_NEWER_REQUIRED');
 assert.equal(r.dependencyLockSha256,null);
});
test('actual entry blocks untracked source and changes to tracked source',t=>{
 const f=fixture(t);writeFileSync(join(f.mobile,'untracked.mjs'),'// fixture');assert.equal(f.run().blocker,'CLEAN_CHECKOUT_REQUIRED');
 rmSync(join(f.mobile,'untracked.mjs'));const tracked=join(f.mobile,'scripts','chart-interaction-plan.mjs');writeFileSync(tracked,readFileSync(tracked,'utf8')+'\n// changed fixture\n');assert.equal(f.run().blocker,'CLEAN_CHECKOUT_REQUIRED');
});
test('actual entry refuses noncanonical release flags and never starts a QA stage',t=>{
 const f=fixture(t),r=f.run({VITE_MOBILE_AI_ENABLED:'TRUE'});assert.match(r.blocker,/INVALID_RELEASE_FEATURE_FLAG: VITE_MOBILE_AI_ENABLED/);assert.equal(r.commit,null);assert.equal(r.profile,null);
});
