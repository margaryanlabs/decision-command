import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readSmallBody} from "../src/lib/veto-charts-request-body.ts";

const url="https://vetointelligence.com/api/vc-billing/nowpayments/ipn";
function request(bytes,headers={}){
 return new Request(url,{method:"POST",body:bytes,headers});
}
function streamRequest(chunks,onCancel=()=>{},close=true){
 const stream=new ReadableStream({
  start(controller){for(const chunk of chunks)controller.enqueue(chunk);if(close)controller.close();},
  cancel(){onCancel();},
 });
 return new Request(url,{method:"POST",body:stream,duplex:"half"});
}
test("parses a bounded JSON webhook object",async()=>{
 const body='{"payment_id":123,"payment_status":"finished"}';
 const parsed=await readSmallBody(request(body,{"content-length":String(Buffer.byteLength(body))}),2300);
 assert.deepEqual(parsed,{payment_id:123,payment_status:"finished"});
});
test("rejects oversized advertised Content-Length before reading",async()=>{
 const parsed=await readSmallBody(request('{"ok":true}',{"content-length":"999999999"}),50);
 assert.equal(parsed,null);
});
test("rejects unadvertised oversized chunked streams and cancels them",async()=>{
 let canceled=false;
 const req=streamRequest([new Uint8Array(48),new Uint8Array(48)],()=>{canceled=true;},false);
 assert.equal(await readSmallBody(req,64),null);
 assert.equal(canceled,true);
});
test("enforces UTF-8 byte budget, not JavaScript character count",async()=>{
 const payload='{"label":"é"}';
 assert.ok(Buffer.byteLength(payload)>payload.length);
 const req=streamRequest([new TextEncoder().encode(payload)]);
 assert.equal(await readSmallBody(req,payload.length),null);
});
test("rejects malformed JSON, arrays, scalar JSON and absent body",async()=>{
 for(const raw of ["[1]","null","4","broken","{}{}"]){
  assert.equal(await readSmallBody(request(raw)),null,raw);
 }
 const empty=new Request(url,{method:"POST"});
 assert.equal(await readSmallBody(empty),null);
});
test("rejects malformed UTF-8 and wrong declared lengths",async()=>{
 const malformed=streamRequest([Uint8Array.of(123,34,120,34,58,255,125)]);
 assert.equal(await readSmallBody(malformed),null);
 assert.equal(await readSmallBody(request('{"x":10}',{"content-length":"7"})),null);
 assert.equal(await readSmallBody(request('{"x":1}',{"content-length":"invalid"})),null);
});
test("rejects invalid limits and enforces exact chunk-boundary acceptance",async()=>{
 assert.equal(await readSmallBody(request("{}"),0),null);
 const raw='{"x":1}';
 assert.deepEqual(await readSmallBody(streamRequest([
  Uint8Array.of(123,34,120),Uint8Array.of(34,58,49,125),
 ]),Buffer.byteLength(raw)),{x:1});
});
test("billing route keeps original import contract and no unbounded body read",()=>{
 const code=readFileSync(new URL("../src/lib/veto-charts-billing-http.server.ts",import.meta.url),"utf8");
 assert.match(code,/export \{readSmallBody\} from "\.\/veto-charts-request-body\.ts"/);
 assert.doesNotMatch(code,/request\.text\(\)/);
});
