import test from "node:test";
import assert from "node:assert/strict";
import {parseCouncilPreset,councilWorkspaceHref} from "../src/domain/veto-council-navigation.ts";

test("SEC context retains issuer and only approved equities",()=>{
  assert.deepEqual(parseCouncilPreset({from:"invest",researchSymbol:"AAPL"}),{origin:"invest",ticker:"AAPL",equity:"AAPL"});
  assert.deepEqual(parseCouncilPreset({from:"invest",researchSymbol:"BRK.B"}),{origin:"invest",ticker:"BRK.B"});
});
test("portfolio does not import holdings or position weights",()=>{
  assert.deepEqual(parseCouncilPreset({from:"portfolio",researchSymbol:"BTC",balance:999,riskWeight:100}),{origin:"portfolio"});
  assert.equal(councilWorkspaceHref("portfolio"),"/veto-ai?from=portfolio");
});
test("scalp conveys only base asset, not a falsely matching venue",()=>{
  assert.deepEqual(parseCouncilPreset({from:"scalp",researchSymbol:"ETH",venue:"binance-usdm"}),{origin:"scalp",crypto:"ETH"});
  assert.equal(councilWorkspaceHref("scalp","ETH"),"/veto-ai?from=scalp&researchSymbol=ETH");
});
test("Eye uses the explicitly selected research lens",()=>{
  assert.deepEqual(parseCouncilPreset({from:"eye",lens:"GEOPOLITICS"}),{origin:"eye",eyeLens:"GEOPOLITICS",geopolitics:true});
  assert.deepEqual(parseCouncilPreset({from:"eye",lens:"COMMODITIES"}),{origin:"eye",eyeLens:"COMMODITIES",geopolitics:false});
});
test("invalid, ambiguous or injected contexts fail closed",()=>{
  for(const raw of [{from:["invest"],researchSymbol:"AAPL"},{from:"invest",researchSymbol:["AAPL"]},{from:"scalp",researchSymbol:"BTC/USDT"},{from:"eye",lens:"unknown"},{from:"invest",researchSymbol:"../../admin"},{from:"other"}]){
    assert.deepEqual(parseCouncilPreset(raw),{});
  }
  assert.equal(councilWorkspaceHref("invest","A&B"),null);
});
