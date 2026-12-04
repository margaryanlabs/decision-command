import test from "node:test";
import assert from "node:assert/strict";
import {pilotCryptoInstrument,researchCrypto,projectReceivedCryptoResearch} from "../src/domain/veto-crypto-research.ts";
import {projectFinancialContext} from "../src/domain/veto-financial-context.ts";
const observedMs=Date.parse("2026-12-01T12:00:00Z"),availableMs=observedMs+1000,cutoffMs=observedMs+60000,evidenceId="a".repeat(64),artifactId="b".repeat(64);
const instrument=pilotCryptoInstrument("BTCUSDT"),ctx=projectFinancialContext(instrument,cutoffMs,{instrumentId:instrument.id,source:"binance_us_spot_klines",evidenceId,observedMs,availableMs,interval:"1h",observationKind:"CLOSED_BAR"},{source:"binance_us_spot_klines",allowed:true,maxAgeMs:7200000});
const base={state:"OBSERVED",context:{instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},evidence_id:evidenceId,artifact_id:artifactId,observed_ms:observedMs,available_ms:availableMs};
const regime={version:"closed-bar-regime-v1",evidence_id:evidenceId,observed_ms:observedMs,decision:"WAIT",grants_execution_authority:false,liquidity_status:"NOT_MEASURED",trend:"TREND_UP",structure:"HIGHER_HIGH_HIGHER_LOW",volatility_state:"COMPARABLE",efficiency_24h:.8};
const reply={version:"contextual-agent-v1",decision:"WAIT",grants_execution_authority:false,quality_claim:"NOT_ESTABLISHED",answer:"fixture",mode:"RULE_BASED",evidence:[{tool:"market",payload:{...base,decision:"WAIT",facts:{close:100,return_1h_pct:1,return_24h_pct:2,range_low_24h:90,range_high_24h:110},market_regime:regime}},{tool:"challenge",payload:{...base,decision:"WAIT",risk_authority:false,hypothesis:{status:"UNPROVEN"}}},{tool:"memory",payload:{...base,quality_claim:"NOT_ESTABLISHED"}}]};
test("exact pilot scope and common receipt project existing market and regime",()=>{
 for(const s of ["BTCUSDT","ETHUSDT","SOLUSDT"])assert.equal(pilotCryptoInstrument(s).currency,"USDT");
 assert.equal(pilotCryptoInstrument("BTCUSD"),null);assert.equal(pilotCryptoInstrument("BNBUSDT"),null);
 const r=researchCrypto(ctx,reply);assert.equal(r.state,"OBSERVED");assert.equal(r.snapshot.close,100);
 assert.equal(r.regime.trend,"TREND_UP");assert.equal(r.challenge,"UNPROVEN");assert.equal(r.memory,"EVIDENCE_BOUND");
 assert.equal(r.derivatives,"SEPARATE_SCOPE_REQUIRED");assert.equal(r.authorizesTrade,false);
});
test("no cross-venue, quote or future observation substitution",()=>{
 for(const extra of [{venue:"Kraken Spot"},{currency:"USD"},{id:"spot:binance:BTCUSDT"}])assert.equal(researchCrypto({...ctx,instrument:{...ctx.instrument,...extra}},reply).reason,"INVALID_SCOPE");
 assert.equal(researchCrypto({...ctx,cutoffMs:observedMs+7200000},reply).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchCrypto({...ctx,observation:{...ctx.observation,availableMs:cutoffMs+1}},reply).reason,"UNVERIFIED_RECEIPT");
 assert.equal(researchCrypto({...ctx,dataState:"STALE"},reply).reason,"UNVERIFIED_RECEIPT");
});
test("conflicting market, challenge and memory artifacts fail together",()=>{
 for(const extra of [{artifact_id:"c".repeat(64)},{context:{...base.context,venue:"binance"}},{observed_ms:observedMs-3600000}]){
  const r={...reply,evidence:reply.evidence.map(e=>e.tool==="memory"?{...e,payload:{...e.payload,...extra}}:e)};
  assert.equal(researchCrypto(ctx,r).reason,"CONFLICTING_COMMON_EVIDENCE");
 }
});
test("invalid optional regime is unavailable and does not imply measured liquidity",()=>{
 const r={...reply,evidence:reply.evidence.map(e=>e.tool==="market"?{...e,payload:{...e.payload,market_regime:{...regime,liquidity_status:"MEASURED"}}}:e)};
 assert.equal(researchCrypto(ctx,r).regime,null);
 assert.equal(researchCrypto(ctx,{...reply,grants_execution_authority:true}).reason,"INVALID_REPLY");
});

test("mobile and web receive the same canonical receipt, not an independent verification",()=>{
 const r=projectReceivedCryptoResearch(reply,"BTCUSDT",cutoffMs);
 assert.equal(r.clockBasis,"CLIENT_RECEIPT_TIME");assert.equal(r.context.instrument.id,instrument.id);
 assert.equal(r.research.receiptId,evidenceId);assert.equal(r.sourceVerification,"SERVER_REPORTED");
 assert.equal(r.authorizesTrade,false);assert.equal(r.research.snapshot.close,100);
 for(const [raw,symbol,at] of [[reply,"ETHUSDT",cutoffMs],[reply,"BTCUSDT",observedMs],[reply,"BTCUSDT",observedMs+7200000],[{...reply,grants_execution_authority:true},"BTCUSDT",cutoffMs],[{...reply,evidence:reply.evidence.map(e=>e.tool==="memory"?{...e,payload:{...e.payload,artifact_id:"c".repeat(64)}}:e)},"BTCUSDT",cutoffMs]])
  assert.equal(projectReceivedCryptoResearch(raw,symbol,at),null);
});
