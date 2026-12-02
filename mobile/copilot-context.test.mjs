import {test} from "node:test";
import assert from "node:assert/strict";
import {chartContext,copilotTarget,copilotQuestion,sameChartContext} from "./src/copilot-context.mjs";
const btc={coin:"BTC",base:"BTC",quote:"USD",venue:"Hyperliquid",kind:"perp",interval:"4h",state:"READY",close:1700000000000,selected:"level:1"};
test("exact venue identity and close are preserved",()=>{assert.deepEqual(chartContext(btc),btc);assert.equal(sameChartContext(chartContext(btc),btc),true)});
test("unknown source or invalid identity rejected",()=>{for(const c of [{...btc,venue:"Binance"},{...btc,coin:"BTC..x"},{...btc,interval:"fake"},{...btc,kind:"stock"}])assert.equal(chartContext(c),null)});
test("future or invalid close is never asserted as evidence",()=>{assert.equal(chartContext({...btc,close:Date.now()+100000}).close,null);assert.equal(chartContext({...btc,close:"1"}).close,null)});
test("HIP3 and spot never map to a different instrument",()=>{for(const c of [{...btc,coin:"xyz:BTC"},{...btc,kind:"spot"},{...btc,quote:"USDC"},{...btc,coin:"ETH",base:"BTC"}])assert.equal(copilotTarget(chartContext(c)),null)});
test("core perps are explicit cross-source research topics only",()=>{assert.deepEqual(copilotTarget(chartContext(btc)),{symbol:"BTCUSDT",source:"Hyperliquid",target:"Binance.US",interval:"1h"});assert.match(copilotQuestion(chartContext(btc),false),/do not treat the venues or timeframes as equivalent/);assert.match(copilotQuestion(chartContext(btc),true),/не считай/);});

test("receipt timestamp is retained and future or malformed receipt withheld",()=>{const fetchedAt=Date.now()-1000;assert.equal(chartContext({...btc,fetchedAt}).fetchedAt,fetchedAt);assert.equal(chartContext({...btc,fetchedAt:Date.now()+10000}).fetchedAt,null);assert.equal(chartContext({...btc,fetchedAt:"fake"}).fetchedAt,null)});
