import {test} from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {route,waitForPreview} from "./operator-preview-server.mjs";
test("only AI route and server gateway",()=>{
 for(const [m,p] of [["GET","/veto-ai?lang=ru"],["GET","/assets/app-a.js"],["POST","/api/veto-synapse"],["GET","/api/veto-synapse?access=1"]])assert.equal(route(m,p),"forward");
 for(const [m,p] of [["GET","/charts"],["GET","/helix"],["GET","/api/vc-billing/membership"],["GET","/assets/../api/a.js"],["GET","/assets/%2e%2e/x.js"],["POST","/veto-ai"],["GET","//veto-ai"]])assert.equal(route(m,p),"deny");
 assert.equal(route("GET","/"),"redirect");
});

async function withUpstream(handler,run){
 const server=http.createServer(handler);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await run(server.address().port);}finally{await new Promise(resolve=>server.close(resolve));}
}
test('preview waits for actual AI SSR success',async()=>{
 let attempts=0;
 await withUpstream((req,res)=>{assert.equal(req.url,'/veto-ai');assert.equal(req.headers.authorization,undefined);res.writeHead(++attempts<3?503:200);res.end();},async port=>{
   await waitForPreview(port,{deadlineMs:1000,retryMs:10,probeTimeoutMs:100});assert.equal(attempts,3);
 });
});
test('preview refuses non-successful AI route',async()=>{
 await withUpstream((req,res)=>{res.writeHead(404);res.end();},async port=>{
   await assert.rejects(waitForPreview(port,{deadlineMs:100,retryMs:10,probeTimeoutMs:50}),/PREVIEW_SSR_NOT_READY/);
 });
});
test('preview refuses a hanging SSR route',async()=>{
 await withUpstream((req,res)=>{},async port=>{
   await assert.rejects(waitForPreview(port,{deadlineMs:100,retryMs:10,probeTimeoutMs:30}),/PREVIEW_SSR_NOT_READY/);
 });
});
