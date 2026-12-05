import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { audit } from './audit.mjs';
const g=JSON.parse(readFileSync(new URL('./genome.json', import.meta.url),'utf8'));
assert.equal(audit(g).authorized,0);
const cases=[["duplicate",x=>x.entries.push(x.entries[0])],["authorization",x=>x.entries[0].authorized=true],["unknown promoted",x=>x.entries.find(e=>e.status==="UNKNOWN").status="SCREEN_FAILED"],["economic mismatch",x=>x.economics[0].net10+=1],["impossible groups",x=>x.economics[0].groups=1000],["invalid blob",x=>x.entries[0].blob="unknown"]];
for(const [name,mut] of cases){const x=structuredClone(g);mut(x);assert.throws(()=>audit(x),undefined,name);}
console.log('Q037A audit cases passed');
