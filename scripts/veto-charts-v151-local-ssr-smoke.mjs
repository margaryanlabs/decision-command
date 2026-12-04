#!/usr/bin/env node
/**
 * V151 real Nitro boundary test. Starts the built SSR server locally with all
 * merchant/private-memory credentials stripped. Does not send OTP or create orders.
 * A static site alone cannot pass this test.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawn,spawnSync} from "node:child_process";
import {createServer} from "node:net";
import {once} from "node:events";

/* V170_FULL_PRODUCTION_QA: staging must pass the exact historical V134
 * production pipeline before its branch can replace the live service.
 * This gate is opt-in ONLY on staging, because production already runs
 * qa:charts-v134-candidate as its build command. Merchant acceptance OFF. */
if(process.env.VETO_CHARTS_FULL_RELEASE_QA==="true"){
 const qa=spawnSync("npm",["run","qa:charts-v134-candidate"],{
  stdio:"inherit",timeout:360_000,env:{
   ...process.env,
   VETO_CHARTS_PRODUCTION_CANDIDATE:"false",
   VETO_CHARTS_PAYMENTS_ENABLED:"false",
   VETO_CHARTS_SUPABASE_SECRET_KEY:"",
   VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY:"",
   VETO_CHARTS_NOWPAYMENTS_API_KEY:"",
   VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:"",
  }
 });
 if(qa.error||qa.status!==0)
  throw Error("V170_FULL_PRODUCTION_QA_FAILED: "+(qa.error?.message??qa.status));
 console.log("PASS V170: merged V134 production QA + V155 multi-market/SSR/payments offline");
}


// Independent calculations must pass in the exact deployed preview build.
const mathematicalQA=spawnSync(process.execPath,[
 "--experimental-strip-types","--test",
 "tests/auto-chart-analysis.test.mjs",
 "tests/veto-charts-structure.test.mjs",
 "tests/veto-charts-v162-fibonacci-provenance.test.mjs",
 "tests/veto-charts-v165-multivenue-research.test.mjs",
 "tests/veto-charts-v164-mobile-research-dock.test.mjs",
 "tests/veto-charts-v166-mobile-scroll-sources.test.mjs",
 "tests/veto-charts-v167-venue-overview.test.mjs",
],{stdio:"inherit",env:process.env,timeout:40000});
if(mathematicalQA.error||mathematicalQA.status!==0){
 throw new Error("CHART_MATH_QA_FAILED: "+(mathematicalQA.error?.message??mathematicalQA.status));
}
console.log("PASS V162: independent Fibonacci/structure/venue source mathematical QA");

/* Release gate for one-time Charts payments: protocol, signature/HMAC,
 * owner isolation, atomic SQL intent, refund and UX invariants. No network
 * calls to merchant, no OTP, and no live charge in this deterministic QA. */
const paymentsQA=spawnSync(process.execPath,[
 "--experimental-strip-types","--test",
 "tests/veto-charts-payment-protocol.test.mjs",
 "tests/veto-charts-payment-security.test.mjs",
 "tests/veto-charts-billing-full.test.mjs",
 "tests/veto-charts-v124-owner-boundary.test.mjs",

],{stdio:"inherit",env:{
 ...process.env,VETO_CHARTS_PAYMENTS_ENABLED:"false",
 VETO_CHARTS_SUPABASE_SECRET_KEY:"",
 VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY:"",
 VETO_CHARTS_NOWPAYMENTS_API_KEY:"",
 VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:"",
},timeout:50000});
if(paymentsQA.error||paymentsQA.status!==0)
 throw Error("CHARTS_PAYMENT_QA_FAILED: "+(paymentsQA.error?.message??paymentsQA.status));
console.log("PASS V163: Charts billing, webhook signature, refund and owner-boundary release gate (offline)");

const port=await new Promise((resolve,reject)=>{
 const server=createServer();
 server.once("error",reject);
 server.listen(0,"127.0.0.1",()=>{
  const address=server.address();
  if(!address||typeof address==="string")return reject(Error("QA_PORT_UNAVAILABLE"));
  server.close(error=>error?reject(error):resolve(address.port));
 });
});
const origin="http://127.0.0.1:"+port;
const child=spawn(process.execPath,[".output/server/index.mjs"],{
 env:{...process.env,PORT:String(port),NITRO_PORT:String(port),
  HOST:"127.0.0.1",NITRO_HOST:"127.0.0.1",
  VETO_CHARTS_PAYMENTS_ENABLED:"false",
  VETO_CHARTS_NOWPAYMENTS_API_KEY:"",
  VETO_CHARTS_NOWPAYMENTS_IPN_SECRET:"",
  VETO_CHARTS_SUPABASE_SECRET_KEY:"",
  VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY:"",
  SUPABASE_SERVICE_ROLE_KEY:"",
  VETO_CHART_MEMORY_WRITE_ENABLED:"false"},
 stdio:["ignore","pipe","pipe"]
});
let launchError=null;
let tail="";
child.on("error",e=>{launchError=e;});
for(const stream of [child.stdout,child.stderr])
 stream.on("data",chunk=>{tail=(tail+String(chunk)).slice(-1000);});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const request=(path,init={})=>fetch(origin+path,{
 method:init.method??"GET",redirect:init.accept==="text/html"?"follow":"error",cache:"no-store",
 signal:AbortSignal.timeout(6000),
 headers:{"Accept":init.accept??"application/json",...(init.method?{"Content-Type":"application/json"}:{})},
 ...(init.body?{body:init.body}:{})
});
async function json(path,method="GET",body){
 const res=await request(path,{method,body});
 const contentType=res.headers.get("content-type")??"";
 assert.match(contentType,/application\/json/i,path+" must be JSON, not HTML fallback");
 assert.match(res.headers.get("cache-control")??"",/no-store/i,path+" must not cache");
 const raw=await res.text();
 assert.ok(raw.length<14_000,path+" response must be bounded");
 const payload=JSON.parse(raw);
 assert.equal(typeof payload,"object");
 assert.ok(!Array.isArray(payload));
 return {status:res.status,body:payload};
}
try{
 assert.notEqual(process.env["VETO_CHARTS_PAYMENTS_ENABLED"],"true",
  "QA refuses to run while payment activation is requested");
 let ready=false;
 for(let i=0;i<100;i++){
  if(launchError||child.exitCode!==null)throw Error("NITRO_EXITED_BEFORE_READY");
  try{
   const r=await request("/api/charts-server-health");
   if(r.status===200){ready=true;break;}
  }catch{}
  await pause(250);
 }
 assert.ok(ready,"V151 real SSR failed to launch with public Charts config");
 const health=await json("/api/charts-server-health");
 assert.equal(health.status,200);
 assert.equal(health.body.chartsIdentity,"CHARTS_ONLY");
 assert.equal(health.body.memoryStore,"NOT_CONFIGURED");
 assert.equal(health.body.prospectiveWritesEnabled,false);
 assert.equal(health.body.authorizesTrade,false);
 const available=await json("/api/vc-billing/availability");
 assert.equal(available.status,200);
 assert.equal(available.body.ready,false);
 assert.deepEqual(available.body.plans,[]);
 assert.equal(available.body.recurring,false);
 const membership=await json("/api/vc-billing/membership");
 assert.equal(membership.status,200);
 assert.equal(membership.body.ready,false);
 assert.equal(membership.body.code,"MEMBERSHIP_NOT_CONFIGURED");
 assert.equal(membership.body.tier,undefined,"Never label an unverifiable membership FREE");
 assert.equal(membership.body.active,undefined,"Never invent inactive entitlement");
 const denied=[
  ["/api/vc-billing/status","GET"],
  ["/api/vc-billing/checkout","POST"],
  ["/api/vc-billing/reconcile","POST"],
  ["/api/vc-billing/nowpayments/ipn","POST"],
 ];
 for(const [path,method] of denied){
  const result=await json(path,method,method==="POST"?"{}":undefined);
  assert.equal(result.status,503,method+" "+path+" must be closed");
  assert.equal(result.body.code,"PAYMENTS_NOT_OPEN");
 }
 const cancelled=await json("/api/vc-billing/membership","POST",'{"action":"cancel_at_period_end"}');
 assert.equal(cancelled.status,503);
 assert.equal(cancelled.body.code,"MEMBERSHIP_NOT_CONFIGURED",
  "Without storage credentials, cancellation must remain unavailable");
 for(const path of ["/","/veto-charts/","/eye-lite/","/community/","/academy/","/pricing/","/billing/","/account/"]){
  let res;
  try{res=await request(path,{accept:"text/html"});}
  catch(error){throw Error("SSR_HTML_FETCH_"+path+"_"+(error instanceof Error?error.message:"UNKNOWN"));}
  assert.equal(res.status,200,"SSR route not available: "+path);
  assert.match(res.headers.get("content-type")??"",/text\/html/,path);
  const html=await res.text();
  assert.ok(html.length>1000&&/VETO/i.test(html),"No actual SSR output "+path);
  assert.ok(!html.includes("veto-home-hero"),"Institutional landing leaked to consumer "+path);
  assert.ok(html.includes('data-vc-global-nav="true"'),"Unified Charts nav missing: "+path);
  assert.ok(html.includes('veto-appearance-toggle'),"Global theme control missing: "+path);
  for(const destination of ["/veto-charts","/eye-lite","/academy","/community","/pricing","/account"]){
    assert.ok(html.includes('href="'+destination),path+" missing product link "+destination);
  }
 }
 const communityPage=await request("/community/",{accept:"text/html"}).then(r=>r.text());
 assert.ok(communityPage.includes('vcom-hero-guide'),"Community meaningful research hero must be present, not removed");
 assert.ok(communityPage.includes('vcom-hero-actions'),"Community publish/discover actions must remain");
 assert.ok(!communityPage.includes('vcom-orbit a'),"Decorative community orbit must be removed");
 const source=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const palette=source("src/components/charts/veto-charts-balanced-theme.css");
 const nav=source("src/components/charts/veto-charts-global-nav.tsx");
 const appearance=source("src/components/system/veto-appearance-toggle.tsx");
 const chart=source("src/components/charts/veto-charts-experience.tsx");
 const chartActions=source("src/components/charts/veto-terminal-v18.tsx");
 const chartCanvas=source("src/components/charts/veto-charts-canvas.tsx");
 assert.match(chart,/const visible = visibleChartObjects\(objects, view.mode, view.layers/,
   "Verified Binance/HIP-3 technical overlays must not be hidden");
 assert.doesNotMatch(chart,/const visible = researchOnlySelected[\s\S]{0,50}\? \[\]/,
   "Cannot show selectable layer controls while zeroing observed objects");
 assert.match(chart,/marketCapabilities\.conditionalScenarios/,
   "Read-only markets must keep VETO Decision/Scenarios blocked");
 assert.match(chartActions,/data-v60-mode-trigger/,
   "Read-only market display mode remains accessible");
 assert.doesNotMatch(chartActions,/<button type="button" disabled=\{researchOnly\}[\s\S]{0,45}data-v60-mode-trigger/,
   "Smart and Pro must never be disabled for observation-only charts");
 assert.match(chartCanvas,/Level: one tap · Trend: two taps/,
   "Manual drawing actions must describe their tap behavior");

 assert.match(palette,/data-veto-appearance="light"/);
 assert.match(palette,/--vc-carbon:#050506/);
 assert.match(palette,/background:#fff!important/);
 assert.match(nav,/VetoAppearanceToggle/);
 assert.match(appearance,/veto:appearance-change/);
 assert.match(chart,/veto:appearance-change/);
 assert.doesNotMatch(chart,/veto-terminal-v19-theme/,"Chart must not persist a conflicting theme");
 const inspector=source("src/components/charts/veto-charts-context-panel.tsx");
 const receiptCss=source("src/components/charts/veto-terminal-source-receipt.css");
 const globalNavCss=source("src/components/charts/veto-charts-global-nav.css");
 assert.match(inspector,/VETO <em>CHARTS<\/em>/,"Research panel must identify consumer Charts");
 assert.doesNotMatch(inspector,/>V94<\/b>/,"No internal V94 badge in user-facing panel");
 assert.match(receiptCss,/max-height:min\(36dvh,290px\)/,"Mobile source receipt must be bounded");
 assert.match(globalNavCss,/\.v18-locale/);
 assert.match(globalNavCss,/\.v18-signin/);

 const v161Eye=source("src/components/charts/veto-eye-v161-neutral.css");
 const v161Chart=source("src/components/charts/veto-charts-v161-mobile-polish.css");
 const marketSource=source("src/domain/veto-market-catalog.ts");
 const picker=source("src/components/charts/veto-market-picker.tsx");
 assert.match(v161Eye,/data-veto-appearance="light"/,"Eye Lite must support white theme");
 assert.match(v161Eye,/--v6-surface:#101011/,"Eye Lite must use neutral graphite");
 assert.match(v161Eye,/--v6-red:#df594c/,"Eye Lite must use restrained brand red");
 assert.match(v161Chart,/\.v60-mode-menu>button>small/,"Mode descriptions must be measured as text");
 assert.match(v161Chart,/height:auto!important/,"Mobile mode popover must not inherit 32px button height");
 assert.match(v161Chart,/\.v43-market-filters/,"Market filters must be mobile-scrollable");
 assert.match(marketSource,/normalizeMarketSearchQuery/,"Issuer aliases must exist");
 assert.match(marketSource,/apple:"aapl"/,"Apple issuer name must map to the exact ticker");
 assert.match(picker,/Apple \/ AAPL/,"Picker needs issuer search affordance");
 assert.match(source("src/components/charts/veto-eye-lite.tsx"),/veto-eye-v161-neutral\.css/);
 const eyeBrief=source("src/components/charts/veto-eye-trader-brief.tsx");
 assert.match(eyeBrief,/useState<FilterValue>\("PRIORITY"\)/,
   "Eye Lite must lead with Focus/Watch evidence, not generic news headlines");
 assert.match(eyeBrief,/f==="ALL"/,
   "Global news must remain available on demand");

 assert.match(chart,/veto-charts-v161-mobile-polish\.css/);
 console.log("PASS V161: Eye Lite neutral/white, mobile chart modes, issuer lookup & honest market picker");
 const landingSource=source("src/components/charts/veto-charts-v86-landing.tsx");
 const communitySource=source("src/components/charts/veto-charts-community.tsx");
 const communitySkin=source("src/components/charts/veto-community-neutral-v158.css");
 assert.match(landingSource,/explore:"Открыть графики"/);
 assert.doesNotMatch(landingSource,/Открыть BTC[^"]*15/i,"No hardcoded trading pair/timeframe in main CTA");
 assert.match(communitySource,/vcom-hero-guide/);
 assert.match(communitySource,/veto-community-neutral-v158\.css/);
 assert.match(communitySkin,/vcom-hero-guide/);
 assert.match(communitySkin,/data-veto-appearance="light"/);
 assert.match(communitySkin,/data-tag="liquidity"/);
 assert.doesNotMatch(communitySkin,/#(?:[0-9a-f]{2})?8736[a-f0-9]{2}/i);
 console.log("PASS V158 Community editorial header, no orbit, neutral material + meaningful tags; Charts CTA generic");
 console.log("PASS V157 balanced theme, product nav, unified chart appearance and routes");
 console.log("PASS V151 Nitro SSR: consumer pages, public health, merchant payments closed, membership UNVERIFIED not fake FREE, no private Memory");
}catch(error){
 console.error("FAIL V151 Nitro boundary:",error instanceof Error?error.message.slice(0,250):"unknown");
 if(child.exitCode!==null)console.error("Nitro process exited:",child.exitCode);
 process.exitCode=1;
}finally{
 if(child.exitCode===null){
  const exited=once(child,"exit").catch(()=>{});
  child.kill("SIGTERM");
  await Promise.race([exited,pause(2000)]);
  if(child.exitCode===null)child.kill("SIGKILL");
 }
}
