import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createChartContextSession } from '../src/domain/veto-copilot-context-session.mjs';
function runSessionCases(assert) {
  const s=createChartContextSession();
  const btc={venue:"binance_us",market_type:"spot",instrument:"BTCUSDT",base:"BTC",quote:"USDT",timeframe:"1h",anchor_close_ms:1800000000000,replay:false,intent:"EXACT"};
  const eth={...btc,instrument:"ETHUSDT",base:"ETH"};
  assert(s.begin("empty")===null,"empty context");
  s.setActive({...btc,apiKey:"never-copy"});
  const first=s.begin("one");
  assert(!Object.hasOwn(first.request,"apiKey")&&Object.isFrozen(first.request),"allowlist and immutability");
  s.setActive({...btc});assert(s.isCurrent(first),"equal context keeps request");
  s.setActive(eth);s.setActive(btc);assert(!s.isCurrent(first),"ABA race");
  const old=s.begin("same"),latest=s.begin("same");assert(!s.isCurrent(old)&&s.isCurrent(latest),"identity guard");
  s.setMode("PIN");const pin=s.begin("pin");s.setActive(eth);assert(s.isCurrent(pin)&&pin.request.instrument==="BTCUSDT","pinned context");
  assert(s.complete(pin)&&!s.complete(pin),"single completion");
  s.setMode("INDEPENDENT");assert(s.snapshot().scope===null&&s.begin("ind")===null,"independent");
  s.setMode("FOLLOW");assert(s.snapshot().scope.instrument==="ETHUSDT","follow resumes active");
  s.setActive({...eth,replay:true});assert(s.begin("replay")===null,"replay rejected");
  s.setActive({...eth,timeframe:"4h"});const h=s.begin("4h");assert(h.request.timeframe==="4h","no silent timeframe remap");
  s.cancel();assert(!s.isCurrent(h),"cancel");
  let rejected=false;try{s.setActive({...btc,venue:"fake"});}catch{rejected=true;}assert(rejected,"unknown venue rejected");
}
test('COP-002 context lifecycle',()=>runSessionCases((ok,label)=>assert.ok(ok,label)));
