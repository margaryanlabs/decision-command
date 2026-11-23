import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {helixExecutionPath,helixExecutionPathMatrix}
  from "../src/domain/veto-helix-execution-path.ts";

const symbol=(venue,segment,symbol,contractType,settlement,quote="USDT")=>({
  venue,segment,symbol,base:symbol.startsWith("ETH")?"ETH":symbol.startsWith("SOL")?"SOL":symbol.startsWith("DOGE")?"DOGE":"BTC",quote,settlement,contractType,
  quantityUnit:segment==="coin_m"?"CONTRACTS":"BASE",
  contractSize:null,priceTick:"0.1",quantityStep:"0.001",
  minQuantity:"0.001",minNotional:"5",liveExecutionGrant:false,
});
test("3x3 market matrix never grants user access",()=>{
  const matrix=helixExecutionPathMatrix();
  assert.equal(matrix.length,9);
  assert.equal(new Set(matrix.map(x=>x.venue+":"+x.segment)).size,9);
  assert.deepEqual(matrix.filter(x=>x.path==="CONDITIONAL")
    .map(x=>x.venue+":"+x.segment),["binance:spot","binance:usd_m"]);
  for(const entry of matrix){
    if(entry.venue!=="binance"||entry.segment==="coin_m")
      assert.equal(entry.path,"DISCOVERY");
  }
});
test("current Binance BTC/ETH/SOL Spot and USD-M paths require separate server authorization",()=>{
  for(const base of ["BTC","ETH","SOL"]){
    const spot=helixExecutionPath(symbol("binance","spot",base+"USDT","SPOT",null));
    const futures=helixExecutionPath(symbol("binance","usd_m",base+"USDT","PERPETUAL","USDT"));
    assert.equal(spot.status,"CONDITIONAL_SERVER_PATH");
    assert.equal(spot.serverMarket,"spot");
    assert.equal(futures.status,"CONDITIONAL_SERVER_PATH");
    assert.equal(futures.serverMarket,"futures");
    assert.equal(spot.authorizedForLive,false);
    assert.equal(futures.authorizedForLive,false);
    assert.equal(spot.requiresOwnerVerification,true);
  }
});
test("inverse contracts, unapproved pairs and other venues are discovery only",()=>{
  const fixtures=[
    symbol("binance","coin_m","BTCUSD_PERP","PERPETUAL","BTC","USD"),
    symbol("binance","usd_m","BTCUSDC","PERPETUAL","USDC","USDC"),
    symbol("binance","usd_m","DOGEUSDT","PERPETUAL","USDT"),
    symbol("binance","usd_m","BTCUSDT","CURRENT_QUARTER","USDT"),
    symbol("bybit","spot","BTCUSDT","SPOT",null),
    symbol("bybit","usd_m","BTCUSDT","LinearPerpetual","USDT"),
    symbol("bybit","coin_m","BTCUSD","InversePerpetual","BTC","USD"),
    symbol("okx","spot","BTC-USDT","SPOT",null),
    symbol("okx","usd_m","BTC-USDT-SWAP","LINEAR_SWAP","USDT"),
    symbol("okx","coin_m","BTC-USD-SWAP","INVERSE_SWAP","BTC","USD"),
  ];
  for(const item of fixtures){
    const x=helixExecutionPath(item);
    assert.equal(x.status,"RESEARCH_DISCOVERY",item.symbol+" "+item.venue);
    assert.equal(x.authorizedForLive,false);
    assert.equal(x.serverMarket,null);
  }
});
test("UI's capability messages do not silently enroll or place trades",()=>{
  const ui=readFileSync("src/components/charts/veto-helix-market-universe.tsx","utf8");
  const domain=readFileSync("src/domain/veto-helix-execution-path.ts","utf8");
  const server=readFileSync("src/lib/veto-charts-live-execution.server.ts","utf8");
  assert.match(ui,/Exchange market coverage matrix/);
  assert.match(ui,/Server path available · NOT authorized/);
  assert.match(ui,/Research only · execution not enabled/);
  assert.match(ui,/helixExecutionPath\(selected\)/);
  assert.doesNotMatch(ui,/action:"bot-start"|execute-mainnet-pilot|submitChartsSpotIntent/);
  assert.match(domain,/authorizedForLive:false/);
  assert.match(server,/managedLiveTradingHostEnabled\("spot"\)/);
  assert.match(server,/connectChartsBinanceFutures/);
  assert.match(server,/account\.venue!=="binance"/);
});
