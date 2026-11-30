import assert from "node:assert/strict";
import {chromium} from "playwright";

const origin=process.env.VETO_QA_ORIGIN??"http://127.0.0.1:4184";
const project="zomtqhwbkzvgbaxfzxvs";
const identity={id:"11111111-1111-4111-8111-111111111111", email:"owner@fixture.invalid",role:"authenticated",aud:"authenticated"};
const token="synapse-browser-fixture";
const session={user:identity,access_token:token,refresh_token:token,
  expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer"};

const browser=await chromium.launch({executablePath:process.env.VETO_CHROMIUM_PATH,args:["--no-sandbox","--disable-dev-shm-usage"]});
try {
  for(const width of [320,390,820,1440]){
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"});
    await context.addInitScript(({name,session})=>localStorage.setItem(name,JSON.stringify(session)),
      {name:`sb-${project}-auth-token`,session});
    let asks=0,queries=0,modelReads=0;
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      const json=(data,status=200)=>route.fulfill({status,json:data,headers:{"Access-Control-Allow-Origin":"*"}});
      if(url.origin===origin){
        if(url.pathname!=="/api/veto-synapse"){
          if(url.pathname.startsWith("/api/"))return json({},404);
          return route.continue();
        }
        assert.equal(route.request().headers().authorization,`Bearer ${token}`);
        if(url.searchParams.get("access")==="1")return json({code:"AUTHORIZED",scope:"operator"});
        if(route.request().method()==="GET"){
          if(url.searchParams.get("view")==="model_lab"){
            modelReads++;
            // A malformed HTTP-200 response must never be rendered as a
            // real model candidate. Other widths exercise the real contract.
            if(width===320)return json({datasets:[],jobs:[]});
            return json({
              status:"MODEL_REVIEW_AVAILABLE",quality_claim:"NOT_ESTABLISHED",
              grants_execution_authority:false,candidate_count:1,
              limitations:["Synthetic browser fixture, not real model evidence"],
              models:[{
                candidate_id:"1".repeat(64),status:"OFFLINE_CANDIDATE",
                scope:{venue:"BINANCE",symbol:"ETHUSDT",market:"spot",interval:"4h"},
                metrics:{train_n:100,holdout_n:60,brier:.17,baseline_brier:.22,holdout_improvement:.05},
                evidence:{passport_hash:"3".repeat(64),source_commit:"5".repeat(40)},
                reason_codes:["INDEPENDENT_SHADOW_REVIEW_REQUIRED"],
                next_research_step:"REQUEST_INDEPENDENT_SHADOW_REVIEW",
                automatically_queued:false,approved_for_live_trading:false,
                grants_execution_authority:false,
              }],
            });
          }
          queries++;
          return json({datasets:[{id:"a".repeat(64),symbol:"ETHUSDT",market:"spot",interval:"4h"}],jobs:[]});
        }
        const request=route.request().postDataJSON();
        if(request.action==="ask"){
          asks++;
          assert.equal(request.payload.context.symbol,"ETHUSDT");
          assert.equal(request.payload.context.mode,"paper");
          return json({answer:"WAIT fixture · VOLATILITY_GUARD",evidence:[{tool:"decision_memory",payload:{id:"b".repeat(64)}}]});
        }
        assert.equal(request.payload.confirmed,true);
        assert.equal(request.payload.dataset_id,"a".repeat(64));
        return json({id:identity.id},202);
      }
      if(url.hostname===project+".supabase.co"){
        if(url.pathname==="/auth/v1/user")return json(identity);
        return json([]);
      }
      return route.abort();
    });
    const page=await context.newPage();
    await page.goto(origin+"/veto-ai?symbol=ETHUSDT&interval=4h&mode=paper");
    await page.locator(".synapse-panel textarea").first().fill("Why did the ETH decision wait?");
    await page.locator(".synapse-panel form").first().locator("button").click();
    await page.getByText("WAIT fixture · VOLATILITY_GUARD").waitFor();
    await page.locator(".synapse-panel > button").click();
    await page.locator("select[name=dataset]").waitFor();
    if(width===320){
      await page.getByText("Model Lab unavailable; existing research workspace remains accessible.").waitFor();
      assert.equal(await page.locator(".synapse-model-lab").count(),0);
    }else{
      await page.getByText("VETO AI / Model Development").waitFor();
      await page.getByText("Brier 0.1700 · baseline 0.2200").waitFor();
      await page.getByText("Global superiority not established").waitFor();
    }
    assert.equal(modelReads,1);
    await page.locator("textarea[name=hypothesis]").fill("Spread volatility explains skipped entries");
    await page.locator("input[name=confirmed]").check();
    await page.locator("form").last().locator("button").click();
    await page.waitForFunction(()=>!document.querySelector("form:last-of-type button")?.disabled);
    assert.equal(asks,1);
    assert.ok(queries>=1);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
    assert.equal(overflow,false);
    await context.close();
    console.log(`PASS Synapse operator fixture at ${width}px: source-bound Model Lab, safe invalid payload, evidence, job confirmation and no overflow`);
  }
} finally {
  await browser.close();
}
