import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {checkpointBytes,verifyCheckpoint} from './checkpoint.mjs';
const h=c=>c.repeat(64);
function fixture(){
 const previous={digest:h('a'),observedAt:100,decisionCount:0,outcomeCount:0};
 const c={schema:'helix.checkpoint.v1',protocolHash:h('b'),decisionCount:1,decisionHead:h('c'),outcomeCount:0,outcomeHead:h('d'),observedAt:200,previousCheckpoint:previous.digest};
 const local={decisionCount:1,decisionHead:h('c'),outcomeCount:0,outcomeHead:h('d')};
 const pairs=['custodian','reviewer'].map(role=>({role,...generateKeyPairSync('ed25519')}));
 const keys=pairs.map(p=>({role:p.role,pem:p.publicKey.export({type:'spki',format:'pem'}),fingerprint:createHash('sha256').update(p.publicKey.export({type:'spki',format:'der'})).digest('hex')}));
 const policy={protocolHash:h('b'),notBefore:101,notAfter:300,keys};
 const signatures=pairs.map((p,i)=>({role:p.role,fingerprint:keys[i].fingerprint,signature:sign(null,checkpointBytes(c),p.privateKey).toString('base64')}));return {c,signatures,policy,previous,local};
}
const run=f=>verifyCheckpoint(f.c,f.signatures,f.policy,f.previous,f.local);
test('valid distinct signatures do not activate or establish trusted time',()=>{const r=run(fixture());assert.equal(r.signaturesValid,true);assert.equal(r.independentCustodyVerified,false);assert.equal(r.trustedTimeVerified,false);assert.equal(r.executionAuthorized,false)});
for(const [n,mut] of [['tampered signed timestamp',f=>f.c.observedAt++],['changed journal head',f=>f.local.decisionHead=h('e')],['wrong protocol',f=>f.policy.protocolHash=h('e')],['expired window',f=>f.policy.notAfter=199],['wrong previous checkpoint',f=>f.previous.digest=h('e')],['backdated checkpoint',f=>f.previous.observedAt=200],['regressed count',f=>f.previous.decisionCount=2],['missing signature',f=>f.signatures.pop()],['duplicate role',f=>f.signatures[1].role='custodian'],['same key twice',f=>{f.policy.keys[1]={...f.policy.keys[0],role:'reviewer'};f.signatures[1]={...f.signatures[0],role:'reviewer'}}],['wrong key fingerprint',f=>f.policy.keys[0].fingerprint=h('e')],['unknown field',f=>f.c.extra=true]])test(n,()=>{const f=fixture();mut(f);assert.throws(()=>run(f))});
