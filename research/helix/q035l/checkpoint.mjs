// Offline verification of signed checkpoint claims, not trusted timestamp issuance.
import {createPublicKey,createHash,verify} from 'node:crypto';
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const check=(v,m)=>{if(!v)throw Error(m)};
const fingerprint=k=>createHash('sha256').update(k.export({type:'spki',format:'der'})).digest('hex');
export function checkpointBytes(c){
 check(c&&c.schema==='helix.checkpoint.v1'&&hex(c.protocolHash)&&hex(c.decisionHead)&&hex(c.outcomeHead)&&Number.isSafeInteger(c.decisionCount)&&c.decisionCount>=0&&c.decisionCount<=179&&Number.isSafeInteger(c.outcomeCount)&&c.outcomeCount>=0&&c.outcomeCount<=537&&Number.isSafeInteger(c.observedAt)&&hex(c.previousCheckpoint),'CHECKPOINT');
 check(Object.keys(c).sort().join(',')==='decisionCount,decisionHead,observedAt,outcomeCount,outcomeHead,previousCheckpoint,protocolHash,schema','SCHEMA');
 return Buffer.from(JSON.stringify([c.schema,c.protocolHash,c.decisionCount,c.decisionHead,c.outcomeCount,c.outcomeHead,c.observedAt,c.previousCheckpoint]));
}
export function verifyCheckpoint(c,signatures,policy,previous,local){
 const bytes=checkpointBytes(c),digest=createHash('sha256').update(bytes).digest('hex');
 check(policy&&hex(policy.protocolHash)&&policy.protocolHash===c.protocolHash&&Number.isSafeInteger(policy.notBefore)&&Number.isSafeInteger(policy.notAfter)&&c.observedAt>=policy.notBefore&&c.observedAt<=policy.notAfter,'POLICY');
 check(previous&&hex(previous.digest)&&c.previousCheckpoint===previous.digest&&Number.isSafeInteger(previous.observedAt)&&c.observedAt>previous.observedAt&&Number.isSafeInteger(previous.decisionCount)&&Number.isSafeInteger(previous.outcomeCount)&&c.decisionCount>=previous.decisionCount&&c.outcomeCount>=previous.outcomeCount,'SEQUENCE');
 check(local&&c.decisionCount===local.decisionCount&&c.decisionHead===local.decisionHead&&c.outcomeCount===local.outcomeCount&&c.outcomeHead===local.outcomeHead,'LOCAL_HEAD');
 check(Array.isArray(policy.keys)&&policy.keys.length===2&&Array.isArray(signatures)&&signatures.length===2,'QUORUM');
 const roles=['custodian','reviewer'],seen=new Set();
 for(const role of roles){const matches=policy.keys.filter(k=>k.role===role),sigs=signatures.filter(s=>s.role===role);check(matches.length===1&&sigs.length===1,'ROLE');const k=createPublicKey(matches[0].pem),id=fingerprint(k),s=sigs[0];check(k.asymmetricKeyType==='ed25519'&&matches[0].fingerprint===id&&!seen.has(id),'KEY');seen.add(id);check(s.fingerprint===id&&typeof s.signature==='string'&&/^[A-Za-z0-9+/]{86}==$/.test(s.signature)&&verify(null,bytes,k,Buffer.from(s.signature,'base64')),'SIGNATURE');}
 return {digest,signaturesValid:true,localHeadsMatch:true,independentCustodyVerified:false,trustedTimeVerified:false,holdoutActivated:false,executionAuthorized:false};
}
