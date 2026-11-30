// Build-time loopback acceptance only. Never sends credentials or calls the live Research API.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
const port=4189;
const origin="http://127.0.0.1:"+port;
const fixtureToken="f".repeat(48);
const env={PATH:process.env.PATH,HOME:process.env.HOME,PORT:String(port),
 VETO_RESEARCH_PRIVATE_ORIGIN:"http://veto-intelligence-private-api-afl3:10000",
 VETO_RESEARCH_GATEWAY_TOKEN:fixtureToken,VETO_SYNAPSE_OPERATOR_ENABLED:"true",
 VETO_SYNAPSE_OPERATOR_IDS:"11111111-1111-4111-8111-111111111111",
 VITE_VETO_CHARTS_SUPABASE_URL:process.env.VITE_VETO_CHARTS_SUPABASE_URL,
 VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY:process.env.VITE_VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY};
const child=spawn(process.execPath,["docs/veto-ai/operator-preview-server.mjs"],{env,stdio:["ignore","pipe","pipe"]});
let ready=false,output="";
const exited=new Promise(resolve=>{child.once("exit",resolve);child.once("error",resolve);});
for(const stream of [child.stdout,child.stderr])stream.on("data",chunk=>{
 output=(output+String(chunk)).slice(-8192);
 if(output.includes("VETO_AI_PREVIEW_INGRESS_READY"))ready=true;
});
const get=(path,method="GET")=>fetch(origin+path,{method,redirect:"manual",signal:AbortSignal.timeout(5000)});
try{
 const end=Date.now()+55000;
 while(!ready&&child.exitCode===null&&Date.now()<end)await delay(200);
 assert.ok(ready,"Preview ingress did not become ready");
 const root=await get("/");
 assert.equal(root.status,302);assert.equal(root.headers.get("location"),"/veto-ai");await root.text();
 const page=await get("/veto-ai");
 assert.equal(page.status,200);assert.match(page.headers.get("content-type")||"",/text\/html/i);
 assert.match(page.headers.get("x-robots-tag")||"",/noindex/);
 const html=await page.text();assert.match(html,/VETO AI/);assert.ok(!html.includes(fixtureToken));
 const gateway=await get("/api/veto-synapse?access=1");
 assert.equal(gateway.status,401);assert.equal((await gateway.json()).code,"AUTH_REQUIRED");
 assert.match(gateway.headers.get("cache-control")||"",/no-store/);
 for(const [path,method] of [["/helix","GET"],["/charts","GET"],["/account","GET"],["/api/charts-spot-automation","POST"],["/api/vc-billing/membership","GET"],["/veto-ai","POST"]]){
   const response=await get(path,method);assert.equal(response.status,404,path);await response.text();
 }
 const asset=html.match(/["'](\/assets\/[A-Za-z0-9_./-]+\.(?:js|mjs|css))["']/);
 assert.ok(asset,"No compiled browser asset in SSR HTML");
 const assetResponse=await get(asset[1]);assert.equal(assetResponse.status,200);assert.ok(!(await assetResponse.text()).includes(fixtureToken));
 console.log("VETO_AI_BUILT_INGRESS_PASS scope=loopback_unauthenticated_only");
}finally{
 if(child.exitCode===null)child.kill("SIGTERM");
 await Promise.race([exited,delay(3000)]);
 if(child.exitCode===null)child.kill("SIGKILL");
}
