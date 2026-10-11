import test from "node:test";
import assert from "node:assert/strict";
import { buildPublicBridgePacket } from "../src/domain/veto-chatgpt-bridge.ts";

test("bridge exports only whitelisted fresh PUBLIC fields, never ledger or wallet", () => {
  const at=Date.parse("2026-10-11T12:00:00Z");
  const row={symbol:"BTC",state:"OBSERVE",isLive:true,updatedAt:at-1000,price:60000,confidence:66,safetyScore:53,evidenceCoverage:71,apiSecret:"DO_NOT_EXPORT",portfolio:{equity:12345}};
  const packet=buildPublicBridgePacket([row],"Explain risk","ru",at);
  assert.equal(packet.eligible,1);
  assert.match(packet.text,/BTC/);
  assert.match(packet.text,/VETO_PUBLIC_APP_PROJECTION/);
  assert.doesNotMatch(packet.text,/DO_NOT_EXPORT|12345|apiSecret|"equity":/);
  assert.match(packet.text,/authorizesTrade": false/);
});
test("stale, invalid, future and non-allowlisted observations are suppressed",()=>{
  const now=Date.parse("2026-10-11T12:00:00Z");
  const make=(symbol,updatedAt,state="WAIT")=>({symbol,isLive:true,updatedAt,state,price:12,confidence:50});
  const packet=buildPublicBridgePacket([
    make("BTC",now-50000),make("ETH",now+5000),make("SOL",now-500,"HACKED"),
    make("UNLISTED",now-200),
  ],"Analyze","en",now);
  assert.equal(packet.eligible,0);
  assert.equal(packet.omitted,3);
  assert.doesNotMatch(packet.text,/"symbol": "UNLISTED"/);
});
test("malformed price/confidence never appear as trusted numbers",()=>{
  const at=Date.parse("2026-10-11T12:00:00Z");
  const p=buildPublicBridgePacket([{symbol:"ETH",state:"OBSERVE",isLive:true,updatedAt:at,price:Infinity,confidence:999}], "", "en",at);
  assert.equal(p.eligible,1);
  assert.match(p.text,/"observedMarketPrice": null/);
  assert.match(p.text,/"modelConfidencePct": null/);
});
