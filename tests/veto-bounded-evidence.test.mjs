import test from 'node:test';
import assert from 'node:assert/strict';
import {readBoundedEvidence as read} from '../src/lib/veto-bounded-evidence.ts';
const valid=()=>Response.json([{id:'a'}]);
test('bounded evidence response',async()=>{
 assert.deepEqual(await read(valid(),4),[{id:'a'}]);
 for(const [r,n] of [
 [Response.json([1,2,3,4,5]),4],
 [Response.json({a:1}),4],
 [new Response('[]'),4],
 [new Response(null,{status:503}),4],
 [new Response('[]',{headers:{'Content-Type':'application/json','Content-Length':'bad'}}),4],
 [new Response('[]',{headers:{'Content-Type':'application/json','Content-Length':'131073'}}),4],
 [new Response(JSON.stringify(['x'.repeat(131072)]),{headers:{'Content-Type':'application/json'}}),4],
 [new Response(Uint8Array.of(255),{headers:{'Content-Type':'application/json'}}),4],
 [new Response('[',{headers:{'Content-Type':'application/json'}}),4]
 ])assert.deepEqual(await read(r,n),[]);
});
