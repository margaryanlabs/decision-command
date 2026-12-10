import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {createServer} from "node:http";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {openHelixResearchRuntime} from "../src/domain/veto-helix-research-runtime.mjs";
import {helixDatasetDigest} from "../src/domain/veto-helix-dataset-admission.mjs";
import {planHelixSensitivity} from "../src/domain/veto-helix-sensitivity.mjs";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222";
const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const planInput={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
const config={lookbacks:[1,2],holdings:[1,2],initialUsd:1000,exposurePct:25,scenarios:[{feeBps:1,slippageBps:1,fundingStressBpsPerBar:0},{feeBps:100,slippageBps:100,fundingStressBpsPerBar:100}]};
const expectedDatasetSha256=helixDatasetDigest(manifest,rows),expectedPlanSha256=planHelixSensitivity(manifest,rows,expectedDatasetSha256,planInput,config).planSha256;
const request={operation:"SYNTHETIC_SENSITIVITY",manifest,rows,expectedDatasetSha256,planInput,config,expectedPlanSha256};
// Test-only Node HTTP harness, not the Nitro/TanStack router. The framework
// server-only marker and extension resolution are adapted for bare Node.
// Auth transport is mocked at fetch; the original verifier itself executes.
test("loopback HTTP acceptance of exact server adapter and Charts verifier (mock Auth transport)",async t=>{
 const dir=mkdtempSync(join(tmpdir(),"helix-http-")),path=join(dir,"state.sqlite");
 const realFetch=globalThis.fetch;
 const env={NODE_ENV:"test",VETO_HELIX_RESEARCH_HOST_MODE:"LOCAL_QA",VETO_HELIX_RESEARCH_READ_ENABLED:"true",VETO_HELIX_RESEARCH_READ_OWNERS:A,VETO_HELIX_RESEARCH_QA_DB:path,VETO_CHARTS_SUPABASE_URL:"https://zomtqhwbkzvgbaxfzxvs.supabase.co",VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:"sb_publishable_testfixture123"};
 const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
 const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==="@tanstack/react-start/server-only"&&/\/veto-(charts-auth|helix-research-host)\.server\.ts$/.test(context.parentURL??""))return {url:"data:text/javascript,export%20%7B%7D",shortCircuit:true};
  if(specifier==="./veto-charts-auth.server"&&context.parentURL?.endsWith("/veto-helix-research-host.server.ts"))return next(specifier+".ts",context);
  return next(specifier,context);
 }});
 let adapter,server,seed;
 t.after(async()=>{try{await adapter?.stopHelixResearchQaHost();await seed?.shutdown({mode:"CANCEL"});if(server?.listening){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}finally{hook.deregister();globalThis.fetch=realFetch;for(const [k,v] of Object.entries(previous))if(v===undefined)delete process.env[k];else process.env[k]=v;rmSync(dir,{recursive:true,force:true});}});
 Object.assign(process.env,env);
 seed=openHelixResearchRuntime(path);assert.equal(seed.create(A,"a",request,"a").status,"RECORDED");assert.equal(seed.create(A,"queued",request,"q").status,"RECORDED");assert.equal(seed.create(B,"secret",request,"s").status,"RECORDED");
 const completed=await seed.dispatch(A,"a").result;assert.equal(completed.record.state.status,"COMPLETED");await seed.shutdown();
 let authCalls=0;
 globalThis.fetch=async(url,init)=>{
  assert.equal(String(url),env.VETO_CHARTS_SUPABASE_URL+"/auth/v1/user");authCalls++;
  assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.equal(init.cache,"no-store");assert.equal(init.headers.apikey,env.VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY);
  const token=init.headers.Authorization;
  if(token==="Bearer a")return Response.json({id:A,user_metadata:{owner:B}});
  if(token==="Bearer b")return Response.json({id:B});
  if(token==="Bearer oversized")return new Response(JSON.stringify({id:A,pad:"x".repeat(17000)}),{headers:{"content-type":"application/json"}});
  if(token==="Bearer upstream")return new Response(null,{status:503});
  return new Response(null,{status:401});
 };
 adapter=await import("../src/lib/veto-helix-research-host.server.ts");
 server=createServer(async(q,s)=>{
  try{const response=await adapter.handleHelixResearchQaRead(new Request("http://127.0.0.1"+q.url,{method:q.method,headers:q.headers}));s.writeHead(response.status,Object.fromEntries(response.headers));s.end(Buffer.from(await response.arrayBuffer()));}catch{s.writeHead(500);s.end();}
 });server.listen(0,"127.0.0.1");await once(server,"listening");
 const base="http://127.0.0.1:"+server.address().port+"/api/veto-helix-research";
 const read=(query="",token="a",method="GET")=>realFetch(base+query,{method,headers:token?{Authorization:"Bearer "+token}:{},signal:AbortSignal.timeout(5000)});
 assert.equal((await read()).status,503);assert.equal(authCalls,0);
 process.env.NODE_ENV="production";await adapter.startHelixResearchQaHost();assert.equal((await read()).status,404);assert.equal(authCalls,0);
 process.env.NODE_ENV="test";await Promise.all([adapter.startHelixResearchQaHost(),adapter.startHelixResearchQaHost()]);
 assert.equal((await read("?owner="+B)).status,400);assert.equal((await read("","a","POST")).status,405);assert.equal((await read("","")).status,401);assert.equal(authCalls,0);
 assert.equal((await read("","bad")).status,401);assert.equal((await read("","b")).status,403);assert.equal((await read("","oversized")).status,503);assert.equal((await read("","upstream")).status,503);
 const response=await read("?limit=1");assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"private, no-store");const {page}=await response.json();assert.equal(page.ownerId,A);assert.deepEqual(page.items.map(x=>x.jobId),["a"]);assert.equal(page.items[0].result.receiptSha256,completed.record.state.lastReceiptSha256);assert.ok(page.items[0].result.computedRuns>0);assert.equal(page.nextCursor,"a");assert.equal(page.liveAuthorized,false);assert.equal(page.validatedProfitability,false);
 const next=await (await read("?after=a")).json();assert.deepEqual(next.page.items.map(x=>x.jobId),["queued"]);assert.equal(next.page.items[0].jobStatus,"QUEUED");
 await adapter.stopHelixResearchQaHost();assert.equal((await read()).status,503);assert.equal(authCalls,6);
});
