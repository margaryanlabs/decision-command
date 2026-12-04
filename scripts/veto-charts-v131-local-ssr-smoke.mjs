#!/usr/bin/env node
/**
 * V131: TEST THE ACTUAL BUILT NITRO SERVER on 127.0.0.1, not just source code.
 * No real credentials, account creation, write method, or trading operation.
 * A genuine owner A/B comparison remains a separate release blocker.
 */
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createServer} from "node:net";
import {once} from "node:events";

const offline=process.argv.includes("--offline");
const healthStatus=offline?503:200;

const port=await new Promise((resolve,reject)=>{
  const probe=createServer();
  probe.once("error",reject);
  probe.listen(0,"127.0.0.1",()=>{
    const address=probe.address();
    if(!address||typeof address==="string")return reject(Error("PORT_BIND_FAILED"));
    const selected=address.port;
    probe.close(error=>error?reject(error):resolve(selected));
  });
});
const origin="http://127.0.0.1:"+port;
const child=spawn(process.execPath,[".output/server/index.mjs"],{
  cwd:process.cwd(),
  env:{
    ...process.env,PORT:String(port),NITRO_PORT:String(port),
    HOST:"127.0.0.1",NITRO_HOST:"127.0.0.1",
    VETO_CHART_MEMORY_WRITE_ENABLED:"false",
    VETO_CHARTS_PAYMENTS_ENABLED:"false",
    VETO_CHARTS_SELLER_POLICY_APPROVED:"",
    VETO_CHARTS_NOWPAYMENTS_API_KEY:"",
    VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:"",
    VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY:"",
    VETO_CHARTS_SUPABASE_SECRET_KEY:"",
    SUPABASE_SERVICE_ROLE_KEY:"",
  },
  stdio:["ignore","pipe","pipe"],
});
let launchError=null;
let tail="";
child.on("error",error=>{launchError=error;});
for(const stream of [child.stdout,child.stderr]){
  stream.on("data",chunk=>{
    tail=(tail+String(chunk)).slice(-2000);
  });
}
const pause=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));
const get=async(path)=>{
  const res=await fetch(origin+path,{
    method:"GET",redirect:"error",cache:"no-store",
    signal:AbortSignal.timeout(5000),
    headers:{Accept:"application/json"},
  });
  return res;
};
try{
  let ready=false;
  let lastHealthStatus=null;
  for(let attempt=0;attempt<100;attempt++){
    if(launchError||child.exitCode!==null)
      throw Error("SSR_PROCESS_EXITED_BEFORE_READY");
    try{
      const response=await get("/api/charts-server-health");
      lastHealthStatus=response.status;
      await response.body?.cancel();
      if(lastHealthStatus===healthStatus){ready=true;break;}
    }catch{/* expected during startup */}
    await pause(250);
  }
  assert.ok(ready,`SSR health expected HTTP ${healthStatus}, last response ${lastHealthStatus??"unavailable"}`);
  const check=async(path,status)=>{
    const res=await get(path);
    assert.equal(res.status,status,"SSR HTTP status for "+path);
    assert.match(res.headers.get("content-type")??"",/application\/json/,
      "API must never return an SPA HTML fallback");
    assert.match(res.headers.get("cache-control")??"",/no-store/);
    const raw=await res.text();
    assert.ok(raw.length<15000,"Bounded API JSON");
    const json=JSON.parse(raw);
    assert.equal(typeof json,"object");
    assert.notEqual(json?.authorizesTrade,true);
    if(status!==200)assert.equal(json?.evidence,undefined);
    return json;
  };
  const health=await check("/api/charts-server-health",healthStatus);
  if(offline){
    assert.equal(health.status,"not_ready");
    assert.equal(health.chartsIdentity,"NOT_CONFIGURED");
  }else{
    assert.equal(health.chartsIdentity,"CHARTS_ONLY");
    assert.equal(health.prospectiveWritesEnabled,false);
    assert.equal(health.institutionalPrivateLink,"NOT_CONNECTED");
    assert.equal(health.memoryStore,"NOT_CONFIGURED",
      "No private storage configured in synthetic QA");
  }
  assert.equal(health.authorizesTrade,false);
  const id="00000000-0000-4000-8000-000000000001";
  const own="/api/charts-decision-evidence?receiptId="+id;
  assert.equal((await check("/api/charts-memory",401)).code,"AUTH_REQUIRED");
  assert.equal((await check(own,401)).code,"AUTH_REQUIRED");
  assert.equal((await check(own+"&receiptId="+id,400)).code,"INVALID_REQUEST");
  assert.equal((await check(own+"&ownerId=foreign",400)).code,"INVALID_REQUEST");
  assert.equal((await check("/api/charts-decision-evidence?receiptId=garbage",400)).code,"INVALID_REQUEST");
  assert.equal((await check("/api/veto-public-readout?symbol=INVALID!",400)).authorizesTrade,false);
  const billing=await check("/api/vc-billing/availability",200);
  assert.deepEqual(billing,{ok:true,ready:false,plans:[],recurring:false});
  for(const path of ["/veto-charts/","/account/"]){
    const response=await fetch(origin+path,{
      cache:"no-store",redirect:"follow",signal:AbortSignal.timeout(7000),
    });
    assert.equal(response.status,200,"Real SSR HTML route "+path);
    assert.match(response.headers.get("content-type")??"",/text\/html/);
    const html=await response.text();
    assert.ok(html.length>1000&&/VETO/i.test(html),
      "SSR route must render real app, not blank or fallback");
  }
  // Production Professional V2 must actually be present in the real SSR artifact.
  // Review-only URL flags cannot turn it off or enable an experimental renderer.
  if(process.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"&&process.env["VITE_CHARTS_REVIEW"]!=="true"){
    for(const path of ["/veto-charts/","/veto-charts/?professional=0&design=legacy&nativeCanvas=1&nativeInteraction=1"]){
      const response=await fetch(origin+path,{cache:"no-store",redirect:"follow",signal:AbortSignal.timeout(7000)});
      assert.equal(response.status,200,"Professional V2 production route "+path);
      const html=await response.text();
      assert.match(html,/data-professional-product="true"/,"Professional V2 must be enabled without QA");
      assert.match(html,/data-vcd-review="true"/,"Professional chart shell must render");
      assert.match(html,/data-vcp-primary-renderer="svg"/,"SVG remains the production renderer");
    }
    console.log("PASS Professional V2 production SSR: default shell, SVG, QA query isolation");
  }
  if(process.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"){
    for(const [path,needle] of [
      ["/","data-v86-landing"],["/login/","VETO ACCESS"],
      ["/register/","VETO ACCESS"],["/account/","VETO ACCESS"],
      ["/terms","Terms of use"],["/privacy","Privacy policy"],
      ["/risk-disclosure","Financial risk disclosure"],["/support","data-veto-support"],
      ["/faq","data-veto-support"],["/onboarding","vc-help-guide"],
      ["/billing-policy","Billing and cancellation"],["/refund-policy","Refunds and payment issues"],
    ]){
      const response=await fetch(origin+path,{
        cache:"no-store",redirect:"follow",signal:AbortSignal.timeout(7000),
      });
      assert.equal(response.status,200,"Charts storefront route must exist: "+path);
      assert.match(response.headers.get("content-type")??"",/text\/html/);
      const html=await response.text();
      assert.ok(html.includes(needle),"V135 route renders wrong product: "+path);
      if(path==="/")assert.ok(!html.includes("veto-home-hero"),
        "Charts storefront must not render institutional landing");
    }
    console.log("PASS V135 actual storefront SSR: Charts home, OTP login/register, account, legal pages, support, FAQ and onboarding");
    for(const [path,marker] of [
      ["/charts","VETO"],
      ["/markets","data-veto-global-workspace"],
      ["/scalp","data-veto-global-workspace"],
      ["/invest","data-veto-global-workspace"],
      ["/portfolio","data-veto-global-workspace"],
      ["/portfolio-ledger","data-veto-global-workspace"],
      ["/portfolio-performance","data-veto-global-workspace"],
      ["/portfolio-scenarios","data-veto-global-workspace"],
      ["/eye","VETO Eye research"],
      ["/eye-lite","VETO Eye"],
      ["/veto-ai","VETO AI"],
      ["/helix-private","HELIX"],
    ]){
      const response=await fetch(origin+path,{redirect:"follow",signal:AbortSignal.timeout(7000)});
      assert.equal(response.status,200,"Commercial workspace status for "+path);
      const html=await response.text();
      assert.equal((html.match(/data-vc-global-nav="true"/g)??[]).length,1,"Shared header for "+path);
      assert.ok(html.includes(marker),"Commercial workspace content for "+path);
      assert.doesNotMatch(html,/class="veto-client-shell relative flex/,"Institutional shell mounted for "+path);
    }
    for(const path of ["/veto-ai","/veto-ai?lang=ru&symbol=SOL"]){
      const response=await fetch(origin+path,{redirect:"follow",signal:AbortSignal.timeout(7000)});
      assert.equal(response.status,200,"Public AI route "+path);
      const html=await response.text();
      assert.match(html,/data-veto-ai-public="true"/,"Public AI must open without operator credentials");
      assert.match(html,/VETO Eye/,"Public research navigation remains available");
    }
    console.log("PASS VETO Global storefront SSR: shared header, commercial workspaces and compatible public URLs");
  }
  console.log("PASS V131 local Nitro SSR: "+(offline?"unconfigured Auth, health 503":"Charts-only identity, health 200")+
    ", private APIs 401, malformed IDs 400, pages 200, no real orders or writes");
}catch(error){
  console.error("FAIL V131 local Nitro SSR:",error instanceof Error?error.message.slice(0,220):"Unknown");
  if(child.exitCode!==null)console.error("SSR server terminated before health, exit code",child.exitCode);
  // Avoid printing process environment or request headers in logs.
  process.exitCode=1;
}finally{
  if(child.exitCode===null){
    const exited=once(child,"exit").catch(()=>{});
    child.kill("SIGTERM");
    await Promise.race([exited,pause(2000)]);
    if(child.exitCode===null)child.kill("SIGKILL");
  }
}
