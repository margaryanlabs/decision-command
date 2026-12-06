import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileLockBlocker} from './release-lock.mjs';
const manifest={name:'veto-intelligence-mobile',version:'0.1.0',dependencies:{react:'19.2.0','@capacitor/core':'8.6.3'},devDependencies:{vite:'8.1.5',plugin:'^5.2.0'}};
const lock={name:manifest.name,version:manifest.version,lockfileVersion:3,packages:{'':structuredClone(manifest),'node_modules/react':{version:'19.2.0'},'node_modules/@capacitor/core':{version:'8.6.3'},'node_modules/vite':{version:'8.1.5'},'node_modules/plugin':{version:'5.3.0'}}};
const edit=fn=>{const l=structuredClone(lock);fn(l);return l};
test('matching npm v3 mobile root and direct pins pass structural preflight',()=>assert.equal(mobileLockBlocker(manifest,lock),null));
test('foreign root lock and malformed schemas are rejected',()=>{
 for(const l of [null,{},edit(x=>x.lockfileVersion=2)])assert.equal(mobileLockBlocker(manifest,l),'MOBILE_LOCK_SCHEMA_MISMATCH');
 assert.equal(mobileLockBlocker(manifest,edit(x=>x.name='tanstack_start_ts')),'MOBILE_LOCK_IDENTITY_MISMATCH');
 assert.equal(mobileLockBlocker(manifest,edit(x=>x.packages[''].version='0.2.0')),'MOBILE_LOCK_IDENTITY_MISMATCH');
});
test('manifest spec changes and extra direct declarations cannot pass',()=>{
 for(const fn of [x=>x.packages[''].dependencies.react='^19.2.0',x=>delete x.packages[''].dependencies['@capacitor/core'],x=>x.packages[''].devDependencies.extra='1.0.0'])assert.equal(mobileLockBlocker(manifest,edit(fn)),'MOBILE_LOCK_MANIFEST_MISMATCH');
});
test('missing or linked direct package entries and conflicting exact versions fail',()=>{
 for(const fn of [x=>delete x.packages['node_modules/@capacitor/core'],x=>x.packages['node_modules/react'].link=true])assert.equal(mobileLockBlocker(manifest,edit(fn)),'MOBILE_LOCK_DIRECT_ENTRY_MISSING');
 for(const [name,version] of [['react','19.2.8'],['vite','8.3.5']])assert.equal(mobileLockBlocker(manifest,edit(x=>x.packages['node_modules/'+name].version=version)),'MOBILE_LOCK_PIN_MISMATCH');
});
