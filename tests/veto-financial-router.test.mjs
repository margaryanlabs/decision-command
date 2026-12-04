import test from "node:test";
import assert from "node:assert/strict";
import {planFinancialResearch, FINANCIAL_TASKS} from "../src/domain/veto-financial-router.ts";
const context=(kind="equity",dataState="OBSERVED")=>({version:"financial-context-v1",instrument:{kind,id:"fixture:"+kind},dataState,authorizesTrade:false});
test("routes exact classes to existing engine candidates without granting invocation",()=>{
 for(const kind of ["equity","depositary_receipt","etf","exchange_traded_product","fx_pair","cash_index","spot_reference","commodity_reference","crypto_spot"]){
  const p=planFinancialResearch("MARKET_OVERVIEW",context(kind));
  assert.equal(p.engine,"MULTI_ASSET_SERIES");assert.equal(p.status,"CANDIDATE");
  assert.equal(p.canInvoke,false);assert.equal(p.authorizesTrade,false);
 }
 assert.equal(planFinancialResearch("COMPANY_FUNDAMENTALS",context()).engine,"SEC_ISSUER_RESEARCH");
 assert.equal(planFinancialResearch("VALUATION",context()).engine,"DCF");
 assert.equal(planFinancialResearch("EARNINGS",context()).engine,"EARNINGS_RESEARCH");
 assert.equal(planFinancialResearch("EARNINGS",context("etf")).reason,"UNSUPPORTED_INSTRUMENT");
 assert.equal(planFinancialResearch("COMPANY_FUNDAMENTALS",context("depositary_receipt")).engine,"SEC_ISSUER_RESEARCH");
});
test("never treats fund, index, commodity, FX or DR as an equity DCF",()=>{
 for(const kind of ["etf","exchange_traded_product","cash_index","spot_reference","commodity_reference","fx_pair","depositary_receipt","crypto_spot"]){
  const p=planFinancialResearch("VALUATION",context(kind));
  assert.equal(p.engine,null);assert.equal(p.reason,"UNSUPPORTED_INSTRUMENT");
 }
 assert.equal(planFinancialResearch("FUND_HOLDINGS",context("etf")).engine,"FUND_RESEARCH");
 assert.equal(planFinancialResearch("FUND_HOLDINGS",context("exchange_traded_product")).reason,"UNIMPLEMENTED_ENGINE");
 assert.equal(planFinancialResearch("COMPANY_FUNDAMENTALS",context("cash_index")).reason,"UNSUPPORTED_INSTRUMENT");
});
test("requires dedicated actor and market scopes, no automatic USD to USDT substitution",()=>{
 for(const task of ["PORTFOLIO_RISK","MACRO","CHALLENGE","MEMORY"]){
  const p=planFinancialResearch(task,context("crypto_spot"));
  assert.equal(p.reason,"DEDICATED_SCOPE_REQUIRED");assert.equal(p.engine,null);
 }
 assert.ok(planFinancialResearch("MEMORY",context()).requiredInputs.includes("OWNER_AUTHORIZATION"));
 assert.ok(planFinancialResearch("PORTFOLIO_RISK",context()).requiredInputs.includes("PORTFOLIO_SCOPE"));
});
test("stale or missing evidence stays visible and never grants invocation",()=>{
 for(const dataState of ["OBSERVED","STALE","UNAVAILABLE"]){
  const p=planFinancialResearch("MARKET_OVERVIEW",context("fx_pair",dataState));
  assert.equal(p.contextState,dataState);assert.equal(p.reason,"ADAPTER_REQUIRED");
  assert.ok(p.requiredInputs.includes("EXACT_SERIES"));assert.equal(p.canInvoke,false);
 }
});
test("unknown actions, malformed context and execution fail closed",()=>{
 for(const task of ["BUY","__proto__","constructor",{},null,"market_overview"])
  assert.equal(planFinancialResearch(task,context()).reason,"UNKNOWN_TASK");
 assert.equal(planFinancialResearch("MARKET_OVERVIEW",null).reason,"INVALID_CONTEXT");
 assert.equal(planFinancialResearch("MARKET_OVERVIEW",{...context(),authorizesTrade:true}).reason,"INVALID_CONTEXT");
 for(const task of FINANCIAL_TASKS){
  const p=planFinancialResearch(task,context());assert.equal(p.authorizesTrade,false);assert.equal(p.canInvoke,false);
 }
 assert.equal(planFinancialResearch("EXECUTION",context()).reason,"EXECUTION_FORBIDDEN");
});

test("commodity research only plans supported official energy references",()=>{
 const c=context("commodity_reference");
 for(const symbol of ["WTI","BRENT","NATGAS"])assert.equal(planFinancialResearch("COMMODITY_RESEARCH",{...c,instrument:{...c.instrument,symbol}}).engine,"COMMODITY_RESEARCH");
 assert.equal(planFinancialResearch("COMMODITY_RESEARCH",context("spot_reference")).reason,"UNIMPLEMENTED_ENGINE");
 assert.equal(planFinancialResearch("COMMODITY_RESEARCH",context("etf")).reason,"UNSUPPORTED_INSTRUMENT");
});

test("FX uses supported reference pairs and Treasury requires dedicated macro scope",()=>{
 const c=context("fx_pair");
 assert.equal(planFinancialResearch("FX_RESEARCH",{...c,instrument:{...c.instrument,symbol:"USDJPY"}}).engine,"FX_RESEARCH");
 assert.equal(planFinancialResearch("FX_RESEARCH",{...c,instrument:{...c.instrument,symbol:"BTCUSD"}}).reason,"UNIMPLEMENTED_ENGINE");
 assert.equal(planFinancialResearch("FX_RESEARCH",context("etf")).reason,"UNSUPPORTED_INSTRUMENT");
 assert.equal(planFinancialResearch("TREASURY_CURVE",c).reason,"DEDICATED_SCOPE_REQUIRED");
});

test("crypto candidate must match exact pilot venue and USDT quote",()=>{
 const c=context("crypto_spot");const i={id:"spot:binance_us:BTCUSDT",kind:"crypto_spot",symbol:"BTC",venue:"Binance.US Spot",baseCurrency:"BTC",currency:"USDT"};
 assert.equal(planFinancialResearch("CRYPTO_RESEARCH",{...c,instrument:i}).engine,"CRYPTO_RESEARCH");
 assert.equal(planFinancialResearch("CRYPTO_RESEARCH",{...c,instrument:{...i,currency:"USD"}}).reason,"UNIMPLEMENTED_ENGINE");
 assert.equal(planFinancialResearch("CRYPTO_RESEARCH",context("etf")).reason,"UNSUPPORTED_INSTRUMENT");
});

import {planFinancialScope} from "../src/domain/veto-financial-scope-plan.ts";
const cutoff=1796240000000;
test("scope planning resolves trusted registry and exact crypto pilot without data",()=>{
 const p=planFinancialScope({task:"MARKET_OVERVIEW",symbols:["AAPL","EURUSD","BTCUSDT","SPY"]},cutoff);
 assert.equal(p.status,"PLANNED");assert.equal(p.plans.length,4);
 assert.ok(p.plans.every(x=>x.contextState==="UNAVAILABLE"&&x.canInvoke===false&&x.authorizesTrade===false));
 assert.equal(p.plans[2].instrumentId,"spot:binance_us:BTCUSDT");assert.equal(p.evidenceAvailable,false);
});
test("asset-free questions remain scope requests, not synthetic BTC analysis",()=>{
 const p=planFinancialScope({task:"MACRO",symbols:[]},cutoff);
 assert.equal(p.status,"NEEDS_SCOPE");assert.deepEqual(p.plans,[]);assert.equal(p.canInvoke,false);
});
test("scope rejects invented symbols, ambiguous crypto, execution, and injected evidence",()=>{
 for(const input of [{task:"EXECUTION",symbols:["AAPL"]},{task:"MARKET_OVERVIEW",symbols:["BTC"]},{task:"MARKET_OVERVIEW",symbols:["__proto__"]},{task:"MARKET_OVERVIEW",symbols:["AAPL","AAPL"]},{task:"MARKET_OVERVIEW",symbols:["AAPL"],evidence:[]},{task:"MARKET_OVERVIEW",symbols:["aapl"]},{task:"MARKET_OVERVIEW",symbols:["AAPL","NVDA","MSFT","SPY","QQQ"]}])assert.equal(planFinancialScope(input,cutoff),null);
 assert.equal(planFinancialScope({task:"VALUATION",symbols:["SPY"]},cutoff).plans[0].reason,"UNSUPPORTED_INSTRUMENT");
});


 // Exercise the actual server-to-Mobile wire contract, not hand-written response fixtures.
import { ASSETS } from "../src/domain/asset-catalog.ts";
import { researchInstrument } from "../src/domain/veto-global-instrument-registry.ts";
import { planTasks, planScope, decodeFinancialPlan } from "../mobile/src/financial-plan.mjs";
const wireRegistry=Object.values(ASSETS).map(researchInstrument).filter(Boolean);
test("CORE planning receipts round-trip through Mobile for every public planning task",()=>{
 assert.deepEqual([...planTasks],FINANCIAL_TASKS.filter(task=>task!=="EXECUTION"));
 const scopes=[[],["AAPL"],["SPY"],["EURUSD"],["BTCUSDT"],["WTI"],["AAPL","SPY","EURUSD","BTCUSDT"]];
 for(const task of planTasks)for(const symbols of scopes){
  const label=task+":"+symbols.join(",");
  const scope=planScope(task,symbols.join(","),wireRegistry);
  assert.ok(scope,"Mobile scope "+label);
  const receipt=planFinancialScope(scope.payload,cutoff);
  assert.ok(receipt,"CORE scope "+label);
  const decoded=decodeFinancialPlan(JSON.parse(JSON.stringify(receipt)),scope);
  assert.ok(decoded,"wire contract "+label);
  assert.deepEqual(decoded.plans.map(p=>p.symbol),symbols,label);
  assert.equal(decoded.status,symbols.length?"PLANNED":"NEEDS_SCOPE",label);
  assert.equal(receipt.evidenceAvailable,false,label);
  assert.equal(receipt.authorizesTrade,false,label);
  assert.equal(receipt.canInvoke,false,label);
 }
});
test("Mobile rejects mutated authentic server plans without hiding valid scope",()=>{
 const scope=planScope("MARKET_OVERVIEW","AAPL, BTCUSDT",wireRegistry);
 assert.ok(scope);
 const receipt=planFinancialScope(scope.payload,cutoff);
 assert.ok(decodeFinancialPlan(receipt,scope));
 const first=receipt.plans[0];
 for(const changed of [
  {...receipt,canInvoke:true},
  {...receipt,evidenceAvailable:true},
  {...receipt,plans:[...receipt.plans].reverse()},
  {...receipt,plans:[{...first,requiredInputs:["UNRECOGNIZED"]},receipt.plans[1]]},
  {...receipt,plans:[{...first,contextState:"OBSERVED"},receipt.plans[1]]}
 ])assert.equal(decodeFinancialPlan(changed,scope),null);
});
