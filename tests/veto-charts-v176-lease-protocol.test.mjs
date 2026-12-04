import test from "node:test";
import assert from "node:assert/strict";
import {
 validateV176LeasedDue,V176_CLAIM_TTL_MS,V176_CLAIM_MAX,
} from "../src/domain/veto-charts-v176-lease-protocol.ts";

const NOW=Date.UTC(2026,10,14,12);
const A="11111111-1111-4111-8111-111111111111";
const CLAIM="22222222-2222-4222-8222-222222222222";
const good=()=>({
 owner_user_id:A,
 signed_anchor:{kind:"VETO_CHARTS_SERVER_PROSPECTIVE_ANCHOR_V175"},
 lease_token:CLAIM,
 lease_expires_at_ms:NOW+V176_CLAIM_TTL_MS,
});
test("valid exclusively claimed SSR work has typed owner/token/expiry",()=>{
 assert.equal(V176_CLAIM_MAX,6);
 assert.equal(V176_CLAIM_TTL_MS,180_000);
 assert.deepEqual(validateV176LeasedDue(good(),NOW),good());
});
test("already expired or just-at-expiry leases fail before any market fetch",()=>{
 assert.equal(validateV176LeasedDue(good(),NOW+V176_CLAIM_TTL_MS),null);
 assert.equal(validateV176LeasedDue({...good(),lease_expires_at_ms:NOW-1},NOW),null);
});
test("unbounded future/forged leases fail closed despite plausible owner",()=>{
 assert.equal(validateV176LeasedDue({
  ...good(),lease_expires_at_ms:NOW+V176_CLAIM_TTL_MS+5001,
 },NOW),null);
 assert.ok(validateV176LeasedDue({
  ...good(),lease_expires_at_ms:NOW+V176_CLAIM_TTL_MS+5000,
 },NOW));
});
test("foreign/anonymous/invalid owners and fake token cannot enter the queue",()=>{
 for(const key of ["owner_user_id","lease_token"]){
  for(const bad of ["owner","",null,"evil@example.org","0".repeat(10)]){
   assert.equal(validateV176LeasedDue({...good(),[key]:bad},NOW),null);
  }
 }
});
test("anchor must be structured source evidence, not a string or array",()=>{
 for(const bad of [null,undefined,"HYPERLIQUID:PERP:BTC",[],123]){
  assert.equal(validateV176LeasedDue({...good(),signed_anchor:bad},NOW),null);
 }
});
test("malformed capture clocks, negative now and fractional expiry are withheld",()=>{
 assert.equal(validateV176LeasedDue(good(),-1),null);
 assert.equal(validateV176LeasedDue(good(),0),null);
 assert.equal(validateV176LeasedDue(good(),NaN),null);
 assert.equal(validateV176LeasedDue({...good(),lease_expires_at_ms:NOW+3.5},NOW),null);
});
test("lease claims do not carry fake PnL, Paper orders or exchange trust",()=>{
 const p=validateV176LeasedDue(good(),NOW);
 assert.ok(p);
 assert.deepEqual(Object.keys(p).sort(),[
  "lease_expires_at_ms","lease_token","owner_user_id","signed_anchor",
 ].sort());
 assert.equal(p.realizedPnlUsd,undefined);
 assert.equal(p.paperRunId,undefined);
 assert.equal(p.authorizesLiveOrder,undefined);
});
