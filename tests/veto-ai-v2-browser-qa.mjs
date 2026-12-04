/** Local synthetic browser acceptance only. No real auth, market requests, or production mutations. */
import assert from "node:assert/strict";
import {createServer} from "vite";
import react from "@vitejs/plugin-react";
import {chromium} from "playwright";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("../",import.meta.url));
const base="http://127.0.0.1:44983";
const identity=`
export function vetoChartsSupabase(){
 return {auth:{
  getSession:async()=>({data:{session:{access_token:"fixture-only",user:{id:"fixture-actor"}}},error:null}),
  onAuthStateChange(callback){
   const onSignIn=event=>callback("SIGNED_IN",event.detail);
   window.addEventListener("veto-fixture-sign-in",onSignIn);
   return {data:{subscription:{unsubscribe(){window.removeEventListener("veto-fixture-sign-in",onSignIn);}}}};
  },
 }};
}`;
const server=await createServer({root,configFile:false,plugins:[{name:"veto-fixture-identity",enforce:"pre",resolveId(id){if(id==="@/lib/veto-charts-identity"||id===root+"src/lib/veto-charts-identity"||id===root+"src/lib/veto-charts-identity.ts")return "\0fixture-identity";},load(id){if(id==="\0fixture-identity")return identity;}},react()],resolve:{alias:{"@":root+"src"}},server:{host:"127.0.0.1",port:44983,strictPort:true},envFile:false});
const step=3600000,obs=Math.floor((Date.now()-5000)/step)*step,id="a".repeat(64),asset="BTCUSDT";
const context={instrument:asset,venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"};
const common={state:"OBSERVED",context,evidence_id:id,artifact_id:"b".repeat(64),observed_ms:obs,available_ms:obs+1000,decision:"WAIT"};
const bars=Array.from({length:64},(_,i)=>[obs-(64-i)*step,100,102,99,101,10+i]);
const market={...common,facts:{close:101,range_low_24h:99,range_high_24h:102,return_1h_pct:-.4,return_24h_pct:1,last_complete_4h_return_pct:0},candles:{version:"verified-candles-v1",evidence_id:id,observed_ms:obs,bars}};
const challenge={...common,risk_authority:false,hypothesis:{kind:"DIRECTIONAL_CONTINUATION",direction:"UP",status:"UNPROVEN",confirmation:{metric:"closed_price",operator:">",threshold:102},invalidation:{metric:"closed_price",operator:"<",threshold:99},expires_ms:obs+24*step},assessment:{version:"research-challenge-v1",evidence_id:id,decision:"WAIT",grants_execution_authority:false,risk_firewall_status:"NOT_EVALUATED",probability:null,expected_value:null,primary_direction:"UP",range_condition:{low:99,high:102,inclusive:true},alternatives:[{direction:"DOWN",condition:{metric:"closed_price",operator:"<",threshold:99},status:"UNPROVEN"}]},reasoning:{version:"financial-reasoning-v1",scope:context,evidence_id:id,observed_ms:obs,as_of_ms:obs+2000,facts:{direction_1h:"DOWN",direction_4h:"FLAT",direction_24h:"UP"},contradictions:["FOUR_HOUR_VS_DAILY","HOURLY_VS_DAILY"],conclusion:"DIRECTION_CONFLICT",independent_directional_sources:1,alternative_scenarios:["UP_FIRST","DOWN_FIRST","NO_EXIT"],missing:["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"],evidence_sufficiency:"DESCRIPTIVE_ONLY",probability:null,expected_value:null,decision:"WAIT",grants_execution_authority:false}};
const counts={CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0};
const memory={...common,quality_claim:"NOT_ESTABLISHED",coverage_start_ms:obs,missing_hours:0,active_count:1,resolved_now:counts,checkpoint:{version:"memory-checkpoint-view-v1",scope:"CHECKPOINT_ONLY",historical_origins_independently_replayed:false,evidence_id:id,observed_ms:obs,previous_evidence_id:null,active:[{id:"c".repeat(64),origin_evidence_id:id,origin_ms:obs,known_at_ms:obs+10,expires_ms:obs+24*step,direction:"UP",origin_close:101,confirmation:102,invalidation:99}],resolved:[]},adaptive_review:{version:"adaptive-review-v1",scope:"CHECKPOINT_ONLY",evidence_id:id,observed_ms:obs,missing_hours:0,counts,next_actions:["AWAIT_NEXT_VERIFIED_CLOSE"],historical_origins_independently_replayed:false,predictive_skill:"NOT_ESTABLISHED",calibrated_probability:null,parameter_update:false,training_performed:false,decision:"WAIT",grants_execution_authority:false}};
const fixture={version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED",mode:"RULE_BASED",llm_calls_attempted:0,answer:"Synthetic market observation ["+id+"]\n\nSynthetic reasoning only.",evidence:[{tool:"market",payload:market},{tool:"challenge",payload:challenge},{tool:"memory",payload:memory}]};
let browser;
try{
 await server.listen();
 browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 for(const width of [320,360,375,390,393,414,430,600,700,820,1024,1280,1440,1920]){
  for(const lang of ["en","ru"]){
   const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<=430,hasTouch:width<=430,reducedMotion:"reduce"});
   const page=await ctx.newPage(),errors=[],requests=[],accessTokens=[];
   const checkSessionContinuity=width===390&&lang==="en";
   const signIn=(id,accessToken)=>page.evaluate(({id,accessToken})=>{
    window.dispatchEvent(new CustomEvent("veto-fixture-sign-in",{detail:{user:{id},access_token:accessToken}}));
   },{id,accessToken});
   page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==base)return route.abort();
    if(url.pathname!=="/api/veto-synapse")return route.continue();
    if(route.request().method()==="GET"){
     accessTokens.push(route.request().headers().authorization);
     return route.fulfill({json:{code:"AUTHORIZED",scope:"dialogue"}});
    }
    const body=route.request().postDataJSON();requests.push(body);
    if(checkSessionContinuity&&requests.length===1)await signIn("fixture-actor","fixture-only");
    await new Promise(r=>setTimeout(r,250));
    return route.fulfill({json:fixture});
   });
   try{
    await page.goto(base+"/tests/fixtures/veto-ai-dialogue-browser.html?lang="+lang);
    const composer=page.locator(".vai-input textarea"),send=page.locator(".vai-input button[type=submit]");
    await composer.fill(lang==="ru"?"Проверь рынок":"Review market");
    await send.click();
    await page.locator(".vai-overview").waitFor({timeout:checkSessionContinuity?5000:30000});
    const provenance=page.locator("[data-veto-v3-financial-reference]");
    assert.equal(await provenance.count(),1);
    assert.equal(await provenance.getAttribute("open"),null);
    await provenance.locator("summary").click();
    assert.equal(await provenance.getAttribute("open"),"");
    assert.equal(await provenance.locator("time").count(),2);
    assert.ok((await provenance.innerText()).includes("Binance.US · Spot · 1h"));
    assert.equal(requests.length,1);
    assert.equal(requests[0].action,"contextual_ask");
    assert.equal(requests[0].payload.external_planner,false);
    assert.equal(await page.locator(".vai-reasoning").count(),1);
    assert.equal(await page.locator(".vai-memory-review").count(),1);
    assert.equal(await page.locator(".vai-thinking").count(),0);
    const chart=page.locator(".vai-candle-chart svg");
    await chart.scrollIntoViewIfNeeded();
    const bounds=await chart.boundingBox();
    assert.ok(bounds);
    await chart.click({position:{x:bounds.width*.35,y:bounds.height*.3}});
    assert.equal(await page.locator(".vai-candle-crosshair").count(),1);
    await page.locator(".vai-candle-inspector-head button").last().click();
    assert.equal(await page.locator(".vai-candle-crosshair").count(),0);
    await page.locator(".vai-memory-filters button").nth(2).click();
    assert.equal(await page.locator(".vai-memory-event").count(),0);
    await page.locator(".vai-memory-filters button").first().click();
    assert.equal(await page.locator(".vai-memory-event").count(),1);
    await page.locator(".vai-citation").first().click();
    assert.equal(await page.locator(".vai-evidence").first().getAttribute("open"),"");
    await page.locator(".vai-followup-suggestions button").first().click();
    assert.equal(requests.length,1);
    assert.equal(await page.locator(".vai-context-toggle").getAttribute("aria-pressed"),"true");
    for(const theme of ["dark","light"]){
     if(theme==="light")await page.locator(".vai-controls button").last().click();
     assert.equal(await page.locator(".vai").getAttribute("data-theme"),theme);
     const size=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
     assert.ok(size.scroll<=size.width+2,"Horizontal overflow "+JSON.stringify({width,lang,theme,size}));
    }
    await provenance.locator("summary").click();
    assert.equal(await provenance.getAttribute("open"),null);
    if(checkSessionContinuity){
     assert.deepEqual(accessTokens,["Bearer fixture-only"],"A repeated sign-in must keep the authorized request active");
     const nextAccess=page.waitForResponse(response=>response.ok()&&
      new URL(response.url()).pathname==="/api/veto-synapse"&&response.request().method()==="GET"&&
      response.request().headers().authorization==="Bearer other-fixture-token");
     await signIn("other-fixture-actor","other-fixture-token");
     await nextAccess;
     await page.waitForFunction(()=>document.querySelector(".vai-input textarea")?.value===""&&
      !document.querySelector(".vai-overview"));
     assert.deepEqual(accessTokens,["Bearer fixture-only","Bearer other-fixture-token"]);
     console.log("VETO_AI_SYNTHETIC_SESSION_CONTINUITY_PASS");
    }
    assert.deepEqual(errors,[]);
    console.log("VETO_AI_SYNTHETIC_BROWSER_PASS "+width+" "+lang+" dark/light");
   }finally{await ctx.close();}
  }
 }
}finally{await browser?.close();await server.close();}
