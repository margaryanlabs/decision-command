import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=new URL('../../',import.meta.url);
const registry=JSON.parse(readFileSync(new URL('../integration-registry.json',import.meta.url),'utf8'));
test('integration registry tracks all departments without assuming owner acceptance',()=>{
 const required=['VETO Charts','VETO Global','VETO AI Work','VETO Hybrid','VETO CORE','VETO EYE','VETO Invest','VETO Portfolio','VETO CoPilot'];
 for(const name of required)assert.ok(registry.sources.some(x=>x.department===name),name);
 assert.equal(new Set(registry.sources.map(x=>x.id)).size,registry.sources.length);
 for(const row of registry.sources){assert.ok(row.gates.length);assert.ok(row.revision===null||/^[a-f0-9]{40}$/.test(row.revision));}
 assert.equal(registry.policy.providerCallsFromClient,false);
 assert.equal(registry.policy.unverifiedPayments,false);
 assert.equal(registry.baseline.state,'LIVE_PREVIEW_NOT_OWNER_ACCEPTED');
});
test('admitted upstream blobs match pinned Git hashes byte for byte',()=>{
 for(const row of registry.sources)for(const file of row.files??[]){
  assert.ok(file.path.startsWith('mobile/.global-source/'));
  const bytes=readFileSync(new URL(file.path,root));
  const hash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(hash,file.sha,file.path);
 }
});

test('mobile upstream adapter inventory matches tracked bytes, including adapted files',()=>{
 const inv=JSON.parse(readFileSync(new URL('../upstream-inventory.json',import.meta.url),'utf8'));
 for(const component of inv.components)for(const file of component.files??[]){
  assert.ok(file.dst.startsWith('mobile/'));
  const bytes=readFileSync(new URL(file.dst,root));
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),file.mobile,file.dst);
 }
});
test('every tracked mobile test is registered or has a registered upstream adaptation',()=>{
 const pkg=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
 const inv=JSON.parse(readFileSync(new URL('../upstream-inventory.json',import.meta.url),'utf8'));
 const listed=pkg.scripts.test.split(/\s+/).filter(p=>p.endsWith('.test.mjs')).map(p=>'mobile/'+p);
 const tracked=execFileSync('git',['ls-files','-z','--','mobile'],{cwd:root,encoding:'utf8'}).split('\0').filter(p=>p.endsWith('.test.mjs'));
 assert.equal(new Set(listed).size,listed.length,'duplicate test registration');
 for(const path of listed)assert.ok(tracked.includes(path),'missing tracked test: '+path);
 const exceptions=inv.testRegistration.originalCopies;
 for(const [path,replacement] of Object.entries(exceptions)){
  assert.ok(path.startsWith('mobile/.global-source/tests/'));
  assert.ok(tracked.includes(path)&&!listed.includes(path));
  assert.ok(listed.includes('mobile/'+replacement),'missing adaptation '+replacement);
 }
 for(const path of tracked)assert.ok(listed.includes(path)||Object.hasOwn(exceptions,path),'unregistered test: '+path);
});

test('J6 source audit preserves every mandatory gate and every MFE requirement without declaring acceptance',()=>{
 const a=registry.mobileFirstExperience.mobile1Production.j6Audit;
 assert.match(a.reviewedHead,/^[a-f0-9]{40}$/);assert.equal(a.machine,'HOLD');assert.equal(a.commercial,'HOLD');assert.equal(a.owner,'NOT_ACCEPTED');
 assert.deepEqual(a.gates.map(x=>x.id),Array.from({length:21},(_,i)=>'G'+String(i+1).padStart(2,'0')));
 assert.ok(a.gates.every(x=>x.acceptance==='NOT_ACCEPTED'&&x.remaining&&x.owner));
 assert.deepEqual(a.mfe.map(x=>x.id),registry.mobileFirstExperience.requirements.map(x=>x.id));
 assert.ok(a.mfe.every(x=>x.remaining&&!['ACCEPTED','COMPLETE','DEPLOYED'].includes(x.state)));
 assert.equal(a.ci.jobs,0);assert.equal(a.ci.conclusion,'startup_failure');assert.equal(a.fullSuite,'NOT_RUN');assert.equal(a.physical,'NOT_TESTED');
 assert.equal(a.recordedPreview.state,'PREVIOUSLY_OBSERVED_NOT_RECHECKED');
});
