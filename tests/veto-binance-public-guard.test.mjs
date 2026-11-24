import test from "node:test";
import assert from "node:assert/strict";
import {createBinancePublicGuard} from "../src/domain/veto-binance-public-guard.ts";
const now=Date.parse("2026-11-24T14:38:26Z");
test("retains full exchange cooldown across public consumers",()=>{
  const guard=createBinancePublicGuard();
  guard.observe(418,"2914",now);
  assert.equal(guard.remaining(now),2914000);
  assert.equal(guard.remaining(now+2914000),0);
});
test("shorter and successful responses never reset a longer ban",()=>{
  const guard=createBinancePublicGuard();
  guard.observe(418,"2914",now);
  guard.observe(429,"1",now+1000);
  guard.observe(200,null,now+2000);
  assert.equal(guard.remaining(now+2000),2912000);
});
test("missing headers use conservative defaults, unrelated errors do not block",()=>{
  const guard=createBinancePublicGuard();
  guard.observe(503,null,now);
  assert.equal(guard.remaining(now),0);
  guard.observe(429,null,now);
  assert.equal(guard.remaining(now),60000);
  guard.observe(418,"invalid",now);
  assert.equal(guard.remaining(now),900000);
});
test("runtime instances do not leak state",()=>{
  const a=createBinancePublicGuard(),b=createBinancePublicGuard();
  a.observe(418,"120",now);
  assert.equal(b.remaining(now),0);
});
