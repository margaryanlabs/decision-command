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

test("V205 keeps expected Binance Spot/USD-M catalog probes offline as unavailable",()=>{
  const approved=[
    "https://data-api.binance.vision/api/v3/exchangeInfo",
    "https://fapi.binance.com/fapi/v1/exchangeInfo",
  ];
  for(const url of approved){
    assert.equal(classifyV205QaRequest(url,"GET",origin),"FIXTURE_UNAVAILABLE",url);
    for(const method of ["POST","PUT","DELETE"])
      assert.equal(classifyV205QaRequest(url,method,origin),"BLOCK",
        "optional catalog fixtures must never permit writes");
    assert.equal(classifyV205QaRequest(url+"?symbol=BTCUSDT","GET",origin),"BLOCK");
    assert.equal(classifyV205QaRequest(url+"/extra","GET",origin),"BLOCK");
  }
  assert.equal(classifyV205QaRequest(
    "https://fapi.binance.com/fapi/v1/order","GET",origin),"BLOCK");
  assert.equal(classifyV205QaRequest(
    "https://data-api.binance.vision.evil.example/api/v3/exchangeInfo","GET",origin),"BLOCK");
});

test("V205 locally closes only the expected Hyperliquid public trade/book WebSocket",()=>{
  const known="wss://api.hyperliquid.xyz/ws";
  assert.equal(classifyV205QaRequest(known,"WEBSOCKET",origin),"FIXTURE_UNAVAILABLE");
  for(const url of [
    "wss://api.hyperliquid.xyz/ws?token=secret",
    "wss://api.hyperliquid.xyz/ws/extra",
    "wss://api.hyperliquid.xyz/info",
    "wss://api.hyperliquid.xyz/exchange",
    "wss://api.hyperliquid.xyz.evil.example/ws",
    "ws://api.hyperliquid.xyz/ws",
    "wss://api.bybit.com/v5/public/linear",
  ]){
    assert.equal(classifyV205QaRequest(url,"WEBSOCKET",origin),"BLOCK",url);
  }
  for(const method of ["GET","POST","PUT"]){
    assert.equal(classifyV205QaRequest(known,method,origin),"BLOCK",
      "a WebSocket fixture must never authorize an HTTP request");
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
  assert.match(browser,/classifyV205QaRequest\(url,"WEBSOCKET",address\)/);
  assert.match(browser,/fixtureCalls\.marketStream\+\+/);
  assert.match(browser,/assert\.ok\(fixtureCalls\.marketStream>0/);
  assert.match(browser,/assert\.notEqual\(\(await stream\.innerText\(\)\)\.trim\(\),"LIVE"/);
  assert.match(browser,/socket\.close\(\)/);
  assert.match(browser,/if\(policy==="LOCAL"\)return route\.continue\(\)/);
  assert.match(browser,/if\(policy==="FIXTURE_UNAVAILABLE"\)\{/);
  assert.match(browser,/status:503,contentType:"application\/json"/);
  assert.match(browser,/fixtureCalls\.binanceSpot>0 && fixtureCalls\.binanceUsdm>0/);
  assert.match(browser,/if\(policy!=="FIXTURE_ONLY"\)\{/);
  assert.match(browser,/route\.abort\("blockedbyclient"\)/);
  assert.match(browser,/assert\.deepEqual\(blockedExternal,\[\]/);
  assert.match(browser,/assert\.ok\(fixtureCalls\.candles>0/);
  assert.match(browser,/assert\.ok\(fixtureCalls\.mid>0/);
  assert.match(browser,/execFileSync\("git",\["rev-parse","HEAD"\]/);
  assert.match(browser,/sourceSha:exactSha/);
});
