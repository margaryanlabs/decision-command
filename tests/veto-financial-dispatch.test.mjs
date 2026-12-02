import test from "node:test";
import assert from "node:assert/strict";
import {resolveCurrentScope,resolveCurrentBatch} from "../src/domain/veto-financial-dispatch.ts";
const now=Date.parse("2026-12-03T10:00:00Z");
// Fixture planner mirrors only the relevant candidate fields, not registry validation.
function planner(p){
 if(p.task==="TREASURY_CURVE"&&!p.symbols.length)return {task:p.task,status:"NEEDS_SCOPE",plans:[]};
 const engine={FX_RESEARCH:"FX_RESEARCH",COMMODITY_RESEARCH:"COMMODITY_RESEARCH",COMPANY_FUNDAMENTALS:"SEC_ISSUER_RESEARCH",EARNINGS:"EARNINGS_RESEARCH",CRYPTO_RESEARCH:"CRYPTO_RESEARCH"}[p.task];
 const ids={EURUSD:"fx:otc:EUR-USD",AAPL:"equity:XNAS:AAPL",WTI:"commodity_reference:WTI",BTCUSDT:"spot:binance_us:BTCUSDT"};
 if(!engine||!Array.isArray(p.symbols)||p.symbols.some(s=>!ids[s]))return null;
 return {task:p.task,status:"PLANNED",plans:p.symbols.map(s=>({status:"CANDIDATE",engine,instrumentId:ids[s]}))};
}
const fx={task:"FX_RESEARCH",symbols:["EURUSD"]},treasury={task:"TREASURY_CURVE",symbols:[]},sec={task:"EARNINGS",symbols:["AAPL"]};
const read=p=>resolveCurrentBatch(p,now,planner);
test("bounded batch retains canonical scopes and separate source rights",()=>{const r=read({requests:[fx,treasury,sec,{task:"COMMODITY_RESEARCH",symbols:["WTI"]}]});assert.deepEqual(r.map(s=>s.rightsScope),["ECB_REFERENCE","US_TREASURY_PAR","SEC_NUMERIC_FACTS","EIA_FRED_SPOT"]);assert.equal(r[1].instrumentId,null);assert.equal(r[0].instrumentId,"fx:otc:EUR-USD")});
test("invalid, duplicate, unknown and unimplemented scopes reject whole batch",()=>{for(const requests of [[],[fx,fx],[fx,{task:"CRYPTO_RESEARCH",symbols:["BTCUSDT"]}],[fx,{...sec,actor:"injected"}],[fx,{task:"TREASURY_CURVE",symbols:["AAPL"]}],[fx,sec,treasury,fx,sec]])assert.equal(read({requests}),null);assert.equal(read({requests:[fx],evidence:{}}),null);assert.equal(resolveCurrentScope({task:"EXECUTION",symbols:["AAPL"]},now,planner),null)});
test("annual and quarterly are independent tasks for the same issuer",()=>{assert.equal(read({requests:[sec,{...sec,task:"COMPANY_FUNDAMENTALS"}]}).length,2)});
