import {createHash} from 'node:crypto';
const D=86400000;
export const SYMBOLS=Object.freeze(['BCHUSDT','DOGEUSDT','NEARUSDT']);
export const WINDOWS=Object.freeze([[Date.UTC(2027,0,1),Date.UTC(2027,6,1)],[Date.UTC(2027,6,1),Date.UTC(2028,0,1)]].map(Object.freeze));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const time=x=>Number.isSafeInteger(x)&&x>0;
export function decision(symbol,t,rows,observedAt,blockedUntil=0){
 if(!SYMBOLS.includes(symbol)||!time(t)||t%D||!time(observedAt)||observedAt<t-D||observedAt>=t||!Number.isSafeInteger(blockedUntil)||blockedUntil<0)throw Error('INVALID_DECISION_CLOCK');
 const w=WINDOWS.find(([s,e])=>t>=s+D&&t+3*D<e);if(!w)throw Error('OUTSIDE_FIXED_WINDOW');
 if(!Array.isArray(rows)||rows.length!==32)throw Error('WARMUP');
 const b=rows.map((r,i)=>{const a=t-(33-i)*D,[o,h,l,c]=r.slice(1,5).map(Number),v=Number(r[7]);if(r[0]!==a||r[6]!==a+D-1||![o,h,l,c,v].every(x=>Number.isFinite(x)&&x>0)||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error('CANDLE');return {c,v};});
 const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const past=Array.from({length:30},(_,i)=>Math.log(b[i+1].c/b[i].c)),r=Math.log(b[31].c/b[30].c),m=avg(past),sd=Math.sqrt(past.reduce((s,x)=>s+(x-m)**2,0)/29),v=b[31].v/avg(b.slice(1,31).map(x=>x.v));
 if(![r,m,sd,v].every(Number.isFinite))throw Error('NONFINITE');
 const z=sd>0?(r-m)/sd:null;if(z!==null&&!Number.isFinite(z))throw Error('NONFINITE_Z');
 const qualified=sd>0&&Math.abs(r-m)>=2.5*sd&&v>=1.5&&Math.sign(r)!==0;
 const side=t>=blockedUntil&&qualified?Math.sign(r):0;
 return {schema:'helix.shock.decision.v1',symbol,scheduledAt:t,observedAt,inputHash:hash(rows),shock:r,z,volumeRatio:v,side,reason:t<blockedUntil?'OVERLAP':side?'SIGNAL':'NO_SIGNAL',exitAt:side?t+3*D:null,paperAuthorized:false,liveAuthorized:false};
}
// Local hash chain is tamper-evident only against a separately trusted head.
export function append(previousHash,record){
 if(!/^[0-9a-f]{64}$/.test(previousHash))throw Error('PREVIOUS_HASH');
 const body={previousHash,record};return {...body,hash:hash(body)};
}
export function verifyChain(root,entries,expectedHead){
 if(!/^[0-9a-f]{64}$/.test(root)||!Array.isArray(entries)||!/^[0-9a-f]{64}$/.test(expectedHead))return false;
 let head=root;for(const e of entries){if(!e||e.previousHash!==head||e.hash!==hash({previousHash:head,record:e.record}))return false;head=e.hash;}return head===expectedHead;
}
