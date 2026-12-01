import test from "node:test";
import assert from "node:assert/strict";
import {ASSETS} from "../src/domain/asset-catalog.ts";
import {researchInstrument} from "../src/domain/veto-global-instrument-registry.ts";
import {projectFinancialContext} from "../src/domain/veto-financial-context.ts";
const cutoff=Date.UTC(2026,11,1,12), policy={source:"FIXTURE",allowed:true,maxAgeMs:3600000};
const instrument=symbol=>researchInstrument(ASSETS[symbol]);
const receipt=(id,extra={})=>({instrumentId:id,source:"FIXTURE",evidenceId:"a".repeat(64),observedMs:cutoff-60000,availableMs:cutoff-1000,interval:"1h",observationKind:"CLOSED_BAR",...extra});
test("canonical registry distinguishes equity, ETF, cash index, metals reference and ETP",()=>{
 const instruments=["NVDA","QQQ","NDX","XAU","GLD","WTI","EURUSD"].map(instrument);
 assert.ok(instruments.every(Boolean));
 assert.equal(new Set(instruments.map(i=>i.id)).size,7);
 assert.deepEqual(instruments.map(i=>i.kind),["equity","etf","cash_index","spot_reference","exchange_traded_product","commodity_reference","fx_pair"]);
 for(const i of instruments)assert.equal(projectFinancialContext(i,cutoff,null,null).dataState,"UNAVAILABLE");
});
test("exact identity and source admission required; no cross-asset receipt or source fallback",()=>{
 const i=instrument("NVDA"),r=receipt(i.id);
 const c=projectFinancialContext(i,cutoff,r,policy);
 assert.equal(c.dataState,"OBSERVED");assert.equal(c.authorizesTrade,false);
 assert.equal(projectFinancialContext(instrument("QQQ"),cutoff,r,policy).reason,"IDENTITY_MISMATCH");
 for(const p of [null,{...policy,allowed:false},{...policy,source:"OTHER"},{...policy,maxAgeMs:0}])
  assert.equal(projectFinancialContext(i,cutoff,r,p).observation,null);
});
test("point-in-time context refuses future and invalid chronology; distinguishes stale",()=>{
 const i=instrument("NVDA");
 for(const extra of [{availableMs:cutoff+1},{observedMs:cutoff+1,availableMs:cutoff+2}])
  assert.equal(projectFinancialContext(i,cutoff,receipt(i.id,extra),policy).reason,"AFTER_CUTOFF");
 for(const extra of [{availableMs:cutoff-120000},{evidenceId:"fake"},{evidenceId:["a".repeat(64)]},{interval:null},{observedMs:NaN}])
  assert.equal(projectFinancialContext(i,cutoff,receipt(i.id,extra),policy).reason,"INVALID_RECEIPT");
 assert.equal(projectFinancialContext(i,cutoff,receipt(i.id,{observedMs:cutoff-3600001}),policy).dataState,"STALE");
 assert.equal(projectFinancialContext(i,cutoff,receipt(i.id,{observedMs:cutoff-3600000}),policy).dataState,"OBSERVED");
});
test("source projection is bounded and strips unrelated input fields",()=>{
 const i=instrument("EURUSD"),r=receipt(i.id,{observationKind:"REFERENCE",interval:null,actor:"private",price:999});
 const c=projectFinancialContext(i,cutoff,r,policy);
 assert.equal(c.instrument.currency,"USD");assert.equal(c.instrument.baseCurrency,"EUR");
 assert.equal(c.observation.observationKind,"REFERENCE");
 assert.equal(Object.hasOwn(c.observation,"actor"),false);assert.equal(Object.hasOwn(c.observation,"price"),false);
 assert.equal(c.authorizesTrade,false);
});
