import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectAttachment,MAX_ATTACHMENT_BYTES} from './attachment-intake.mjs';
const file=(name,type,header,size=32)=>({name,type,size,slice:(a,b)=>{assert.equal(a,0);assert.equal(b,16);return {arrayBuffer:async()=>Uint8Array.from(header).buffer}}});
test('recognizes only allowed header candidates, returns metadata not bytes',async()=>{for(const [name,type,header] of [['a.png','image/png',[137,80,78,71,13,10,26,10]],['a.jpg','image/jpeg',[255,216,255]],['a.webp','image/webp',[82,73,70,70,0,0,0,0,87,69,66,80]],['a.pdf','application/pdf',[37,80,68,70,45]]])assert.deepEqual(await inspectAttachment(file(name,type,header)),{state:'selected',name,type,size:32})});
test('rejects spoofed MIME, executable names and mismatched headers',async()=>{assert.equal((await inspectAttachment(file('a.pdf','image/png',[]))).state,'unsupported');assert.equal((await inspectAttachment(file('a.svg','image/svg+xml',[]))).state,'unsupported');assert.equal((await inspectAttachment(file('a.pdf','application/pdf',[137,80,78,71]))).state,'signature')});
test('limits size before reading and rejects unsafe display names',async()=>{const f=file('a.pdf','application/pdf',[],MAX_ATTACHMENT_BYTES+1);f.slice=()=>assert.fail('read oversized');assert.equal((await inspectAttachment(f)).state,'size');for(const name of ['../a.pdf','a\u202e.pdf','a\u0000.pdf'])assert.equal((await inspectAttachment(file(name,'application/pdf',[]))).state,'invalid-name')});
test('read failure does not retain a file',async()=>{const f=file('a.pdf','application/pdf',[]);f.slice=()=>{throw Error('read')};assert.deepEqual(await inspectAttachment(f),{state:'unavailable'})});

test("financial CSV inspection extracts exact values locally and enforces byte limits",async()=>{const bytes=new TextEncoder().encode("metric,value,unit,period_end\nCLOSE,123.45678901,USD,2025-12-31");const f={name:"market.csv",type:"text/csv",size:bytes.length,slice:(a,b)=>{assert.equal(a,0);assert.equal(b,bytes.length);return {arrayBuffer:async()=>bytes.buffer}}};const r=await inspectAttachment(f);assert.equal(r.state,"csv-inspected");assert.equal(r.observations[0].value_decimal,"123.45678901");assert.equal(r.instrument,null);assert.equal(r.expectation?.bytes,bytes.length);assert.match(r.expectation?.sha256,/^[a-f0-9]{64}$/);assert.equal((await inspectAttachment({...f,size:65537,slice:()=>assert.fail("oversized read")})).state,"csv-size");assert.equal((await inspectAttachment({...f,type:"application/pdf"})).state,"unsupported")});

test('PNG fingerprint binds the entire bounded file without implying image validation',async()=>{
 const b=new Uint8Array(64);b.set([137,80,78,71,13,10,26,10]);b[63]=1;
 const reads=[];const f={name:'a.png',type:'image/png',size:b.length,slice:(a,z)=>{reads.push([a,z]);return {arrayBuffer:async()=>b.slice(a,z).buffer}}};
 const first=await inspectAttachment(f);
 assert.deepEqual(reads,[[0,16],[0,64]]);
 assert.equal(first.state,'selected');assert.equal(first.expectation.type,'image/png');assert.equal(first.expectation.bytes,64);assert.match(first.expectation.sha256,/^[a-f0-9]{64}$/);
 assert.equal(Object.hasOwn(first,'bytes'),false);assert.equal(Object.hasOwn(first,'observations'),false);
 b[63]=2;const second=await inspectAttachment(f);assert.notEqual(second.expectation.sha256,first.expectation.sha256);
});
test('PNG truncated or changed full reads cannot produce a fingerprint',async()=>{
 const b=new Uint8Array(64);b.set([137,80,78,71,13,10,26,10]);
 for(const change of ['short','signature']){
  const f={name:'a.png',type:'image/png',size:64,slice:(a,z)=>({arrayBuffer:async()=>z===16?b.slice(0,16).buffer:change==='short'?b.slice(0,63).buffer:new ArrayBuffer(64)})};
  assert.deepEqual(await inspectAttachment(f),{state:'unavailable'});
 }
});

test('aborted inspection never reads or returns a file receipt',async()=>{
 const c=new AbortController();c.abort();const f=file('a.pdf','application/pdf',[]);f.slice=()=>assert.fail('cancelled read');assert.deepEqual(await inspectAttachment(f,c.signal),{state:'cancelled'});
 const d=new AbortController();const b=new Uint8Array(64);b.set([137,80,78,71,13,10,26,10]);let reads=0;const png={name:'camera.png',type:'image/png',size:64,slice:(a,z)=>({arrayBuffer:async()=>{reads++;d.abort();return b.slice(a,z).buffer}})};assert.deepEqual(await inspectAttachment(png,d.signal),{state:'cancelled'});assert.equal(reads,1);
});
test('camera supports only known local image types',async()=>{const {cameraAccept}=await import('./attachment-intake.mjs');assert.equal(cameraAccept,'image/jpeg,image/png,image/webp');});
