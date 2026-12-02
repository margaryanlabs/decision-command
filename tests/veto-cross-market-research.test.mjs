import test from "node:test";
import assert from "node:assert/strict";
import {researchCrossMarket} from "../src/domain/veto-cross-market-research.ts";
const H=3600000,end=Date.parse("2026-12-01T12:00:00Z"),cutoffMs=end+60000;
const id=s=>"spot:binance_us:"+s;
const inst=(s,hash)=>({id:id(s),symbol:s.slice(0,-4),kind:"crypto_spot",venue:"Binance.US Spot",currency:"USDT",state:"OBSERVED",observation:{instrumentId:id(s),source:"binance_us_spot_klines",observationKind:"CLOSED_BAR",interval:"1h",evidenceId:hash.repeat(64),observedMs:end,availableMs:end+1000}});
const world={version:"financial-world-v1",cutoffMs,causalAttribution:false,authorizesTrade:false,instruments:[inst("BTCUSDT","a"),inst("ETHUSDT","b"),inst("SOLUSDT","c")]};
const window=h=>({hours:h,samples:h,start_ms:end-h*H,end_ms:end,left_return_pct:2,right_return_pct:1,relative_return_pp:1,correlation:.7,direction_agreement:.5});
const pair=(s,hash)=>({left:"BTCUSDT",right:s,left_evidence_id:"a".repeat(64),right_evidence_id:hash.repeat(64),left_available_ms:end+1000,right_available_ms:end+1000,windows:[window(24),window(48)]});
const raw={version:"cross-market-v1",anchor:"BTCUSDT",observed_ms:end,as_of_ms:cutoffMs,venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h",decision:"WAIT",causal_attribution:false,used_for_hypothesis:false,grants_execution_authority:false,pairs:[pair("ETHUSDT","b"),pair("SOLUSDT","c")]};
test("reconciles synchronized 24 and 48 hour pilot relationships against world receipts",()=>{
 const r=researchCrossMarket(world,raw);assert.equal(r.state,"OBSERVED");assert.equal(r.links.length,2);assert.equal(r.links[0].windows[0].correlation,.7);
 assert.equal(r.links[0].rightId,id("ETHUSDT"));assert.equal(r.missingPeers.length,0);assert.equal(r.directionalVote,false);assert.equal(r.authorizesTrade,false);
});
test("missing peer or conflicting receipts never promoted to complete coverage",()=>{
 const r=researchCrossMarket({...world,instruments:world.instruments.slice(0,2)},raw);assert.equal(r.state,"PARTIAL");assert.deepEqual(r.missingPeers,[id("SOLUSDT")]);
 const p={...raw.pairs[0],right_evidence_id:"d".repeat(64)};
 assert.equal(researchCrossMarket(world,{...raw,pairs:[p]}).state,"UNAVAILABLE");
 assert.equal(researchCrossMarket(world,{...raw,pairs:[raw.pairs[0],raw.pairs[0]]}).links.length,0);
});
test("rejects cross-venue, wrong quote, future and causal projections",()=>{
 for(const change of [{venue:"binance"},{quote:"USD"},{as_of_ms:cutoffMs+1},{observed_ms:end+H},{causal_attribution:true},{used_for_hypothesis:true},{grants_execution_authority:true}])
  assert.equal(researchCrossMarket(world,{...raw,...change}).reason,"INVALID_PROJECTION");
 assert.equal(researchCrossMarket({...world,instruments:world.instruments.slice(1)},raw).reason,"MISSING_ANCHOR");
});
test("invalid sample, relative return, correlation and agreement fail; undefined correlation stays null",()=>{
 for(const change of [{samples:23},{start_ms:end},{relative_return_pp:2},{correlation:1.1},{direction_agreement:.123}]){
  const p={...raw.pairs[0],windows:[{...window(24),...change},window(48)]};
  assert.equal(researchCrossMarket(world,{...raw,pairs:[p]}).links.length,0);
 }
 const p={...raw.pairs[0],windows:[{...window(24),correlation:null},window(48)]};
 assert.equal(researchCrossMarket(world,{...raw,pairs:[p]}).links[0].windows[0].correlation,null);
});
