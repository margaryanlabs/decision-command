import test from 'node:test';
import assert from 'node:assert/strict';
import {readTelegramBody,validTelegramSession} from '../supabase/functions/veto-charts-telegram/request.ts';
const request=(body,headers={})=>new Request('https://fixture.invalid',{method:'POST',headers:{'Content-Type':'application/json',...headers},body});
test('bounded request accepts a JSON object and exact byte limit',async()=>{
 assert.deepEqual(await readTelegramBody(request('{"action":"login"}')),{ok:true,value:{action:'login'}});
 assert.equal((await readTelegramBody(request(JSON.stringify({x:'a'.repeat(8184)})))).ok,true);
});
test('invalid or oversized body is rejected',async()=>{
 for(const [req,status] of [[request('[]'),400],[request('null'),400],[request('{'),400],[request('{}',{'Content-Type':'text/plain'}),400],[request('{}',{'Content-Length':'oops'}),400],[request('{}',{'Content-Length':'8193'}),413],[request(JSON.stringify({x:'a'.repeat(8185)})),413],[request(JSON.stringify({x:'я'.repeat(5000)})),413],[request(Uint8Array.of(255)),400]]){
  const result=await readTelegramBody(req);assert.equal(result.ok,false);assert.equal(result.status,status);
 }
});
test('invalid or expired session fails closed',()=>{
 const now=Date.parse('2026-12-12T00:00:00Z');
 for(const expires of [null,0,'garbage','2026-12-12T00:00:00Z','2026-12-11T23:59:59Z'])assert.equal(validTelegramSession(expires,now),false);
 assert.equal(validTelegramSession('2026-12-12T00:00:01Z',now),true);
});
