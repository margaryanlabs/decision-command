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
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:"block"});
    await context.addInitScript(({name,session})=>localStorage.setItem(name,JSON.stringify(session)),
      {name:`sb-${project}-auth-token`,session});
    let asks=0,queries=0;
    await context.route("**/*",async route=>{
      const url=new URL(route.request().url());
      const json=(data,status=200)=>route.fulfill({status,json:data,headers:{"Access-Control-Allow-Origin":"*"}});
      if(url.origin===origin){
        if(url.pathname!=="/api/veto-synapse"){
          if(url.pathname.startsWith("/api/"))return json({},404);
          return route.continue();
        }
        assert.equal(route.request().headers().authorization,`Bearer ${token}`);
        if(url.searchParams.get("access")==="1")return json({code:"AUTHORIZED"});
        if(route.request().method()==="GET"){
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
    await page.locator("textarea[name=hypothesis]").fill("Spread volatility explains skipped entries");
    await page.locator("input[name=confirmed]").check();
    await page.locator("form").last().locator("button").click();
    await page.waitForFunction(()=>!document.querySelector("form:last-of-type button")?.disabled);
    assert.equal(asks,1);
    assert.ok(queries>=1);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
    assert.equal(overflow,false);
    await context.close();
    console.log(`PASS Synapse operator fixture at ${width}px: scoped context, tool evidence and job confirmation`);
  }
} finally {
  await browser.close();
}
