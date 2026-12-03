import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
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
