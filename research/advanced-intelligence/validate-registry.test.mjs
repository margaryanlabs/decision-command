import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateRegistry} from './validate-registry.mjs';
const registry=JSON.parse(readFileSync(new URL('./technology-registry.json',import.meta.url),'utf8'));
test('valid registry',()=>assert.equal(validateRegistry(registry).entries,registry.entries.length));
const mutations=[r=>r.entries.push(r.entries[0]),
r=>r.entries[0].commercialValidation=true,
r=>r.entries[0].currentRuntimeVerified=true,
r=>r.entries[0].executionAuthority=true,
r=>r.entries[0].evidence=[],
r=>r.entries[0].evidence[0].blobSha="fake",
r=>r.entries[0].evidence[0].revision="f".repeat(40)];
for(const [i,mutate] of mutations.entries())test('reject invalid registry '+i,()=>{const copy=structuredClone(registry);mutate(copy);assert.throws(()=>validateRegistry(copy));});
