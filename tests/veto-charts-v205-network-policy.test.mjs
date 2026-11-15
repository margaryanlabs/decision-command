import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {classifyV205QaRequest} from "./helpers/veto-charts-v205-qa-network-policy.mjs";

const origin="http://127.0.0.1:4474";

test("V205 permits only the exact compiled local preview origin",()=>{
  for(const path of ["/","/veto-charts/","/assets/chunk.js"]){
    assert.equal(classifyV205QaRequest(origin+path,"GET",origin),"LOCAL");
  }
  assert.equal(classifyV205QaRequest("http://127.0.0.1:4475/assets/chunk.js","GET",origin),"BLOCK");
  assert.equal(classifyV205QaRequest("http://localhost:4474/veto-charts/","GET",origin),"BLOCK");
  assert.equal(classifyV205QaRequest(origin+"/veto-charts/","HEAD",origin),"LOCAL");
  assert.equal(classifyV205QaRequest(origin+"/api/order","POST",origin),"BLOCK",
    "even the local QA server is strictly read-only");
});

test("V205 permits only POST to the exact captured Hyperliquid info endpoint",()=>{
  assert.equal(classifyV205QaRequest("https://api.hyperliquid.xyz/info","POST",origin),"FIXTURE_ONLY");
  for(const path of [
    "https://api.hyperliquid.xyz/info","https://api.hyperliquid.xyz/info?extra=true",
    "https://api.hyperliquid.xyz/exchange","https://api.hyperliquid.xyz/info/v2",
    "https://api.hyperliquid.xyz.evil.example/info",
    "https://api.hyperliquid.xyz@evil.example/info",
  ]){
    if(path==="https://api.hyperliquid.xyz/info"){
      assert.equal(classifyV205QaRequest(path,"GET",origin),"BLOCK");
    }else{
      assert.equal(classifyV205QaRequest(path,"POST",origin),"BLOCK",path);
    }
  }
});

test("V205 blocks auth, billing, unmocked exchanges and non-http destinations",()=>{
  for(const destination of [
    "https://example.supabase.co/auth/v1/otp",
    "https://api.binance.com/api/v3/ticker/price",
    "https://api.bybit.com/v5/order/create",
    "https://api.stripe.com/v1/charges",
    "https://api.hyperliquid.xyz:443/exchange",
    "wss://api.hyperliquid.xyz/info","file:///etc/passwd",
    "not a URL",
  ]){
    assert.equal(classifyV205QaRequest(destination,"POST",origin),"BLOCK",destination);
  }
});

test("V205 invalid base origin fails closed",()=>{
  assert.equal(classifyV205QaRequest("https://api.hyperliquid.xyz/info","POST","not an origin"),"BLOCK");
  assert.equal(classifyV205QaRequest("bad url","POST",origin),"BLOCK");
});

test("V205 real React browser test blocks all nonfixture requests and records exact commit",()=>{
  const browser=readFileSync(new URL("./veto-charts-v204-integrated-browser.mjs",import.meta.url),"utf8");
  assert.match(browser,/classifyV205QaRequest\(requestUrl,requestMethod,address\)/);
  assert.match(browser,/context\.route\("\*\*\/\*",route=>\{/);
  assert.match(browser,/serviceWorkers:"block"/);
  assert.match(browser,/context\.routeWebSocket\("\*\*\/\*",socket=>\{/);
  assert.match(browser,/socket\.close\(\)/);
  assert.match(browser,/if\(policy==="LOCAL"\)return route\.continue\(\)/);
  assert.match(browser,/if\(policy!=="FIXTURE_ONLY"\)\{/);
  assert.match(browser,/route\.abort\("blockedbyclient"\)/);
  assert.match(browser,/assert\.deepEqual\(blockedExternal,\[\]/);
  assert.match(browser,/assert\.ok\(fixtureCalls\.candles>0/);
  assert.match(browser,/assert\.ok\(fixtureCalls\.mid>0/);
  assert.match(browser,/execFileSync\("git",\["rev-parse","HEAD"\]/);
  assert.match(browser,/sourceSha:exactSha/);
});
