import test from "node:test";
import assert from "node:assert/strict";
import { extendedIntervals, extendedSpan, decodeExtendedCandle, extendedHistoryIsCurrent } from "../src/domain/chart-extended-view.ts";
const spot={coin:"BINANCE:SPOT:BTCUSDT",base:"BTC",quote:"USDT",kind:"spot",venue:"Binance",binanceMarket:"spot",binanceSymbol:"BTCUSDT",label:"BTC/USDT"};
const perp={...spot,coin:"BINANCE:USDM:BTCUSDT",kind:"perp",binanceMarket:"usdm"};
const hl={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",label:"Bitcoin"};
const t=1795576200000,now=t+1100;
const frame={e:"kline",s:"BTCUSDT",E:t+1000,k:{s:"BTCUSDT",i:"1s",t,T:t+999,o:"100",h:"102",l:"99",c:"101",v:"0.5",n:2,x:true}};
test("extended availability respects venue and does not duplicate the main terminal",()=>{
  assert.deepEqual(extendedIntervals(spot),["1s","5s","10s","15s","30s","1m","3m","30m","2h","6h","8h","12h"]);
  assert.deepEqual(extendedIntervals(perp),["1m","3m","30m","2h","6h","8h","12h"]);
  assert.deepEqual(extendedIntervals(hl),["1m","3m","30m","2h","8h","12h"]);
  assert.deepEqual(extendedIntervals({...spot,coin:"BINANCE:SPOT:ETHUSDT"}),[]);
  assert.equal(extendedSpan("binance-spot","30s"),30000);
  assert.equal(extendedSpan("binance-usdm","30s"),null);
});
test("Binance stream accepts only matching, structurally valid, actually closed candles",()=>{
  assert.deepEqual(decodeExtendedCandle(frame,spot,"1s",now),{row:{openTime:t,closeTime:t+999,open:100,high:102,low:99,close:101,volume:.5,trades:2},closed:true});
  assert.equal(decodeExtendedCandle(frame,perp,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,s:"ETHUSDT"},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,k:{...frame.k,s:"ETHUSDT"}},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,k:{...frame.k,i:"1m"}},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,k:{...frame.k,T:t+998}},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,k:{...frame.k,v:""}},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,k:{...frame.k,h:"98"}},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle(frame,spot,"1s",t+500),null);
  assert.equal(decodeExtendedCandle({...frame,E:t+500},spot,"1s",now),null);
  assert.equal(decodeExtendedCandle({...frame,E:t-60000},spot,"1s",now),null);
});
test("Hyperliquid candle stream does not claim finality without explicit confirmation",()=>{
  const payload={channel:"candle",data:{...frame.k,s:"BTC",i:"1m",T:t+59999}};
  assert.equal(decodeExtendedCandle(payload,hl,"1m",now)?.closed,false);
  assert.equal(decodeExtendedCandle({...payload,data:{...payload.data,s:"ETH"}},hl,"1m",now),null);
});

test("a connected socket cannot mask missing settled exchange history",()=>{
 assert.equal(extendedHistoryIsCurrent(t+999,1000,t+1100),true);
 assert.equal(extendedHistoryIsCurrent(t+999,1000,t+3999),true);
 assert.equal(extendedHistoryIsCurrent(t+999,1000,t+4000),false);
 assert.equal(extendedHistoryIsCurrent(t+2999,1000,t+4000),true);
 assert.equal(extendedHistoryIsCurrent(t+4999,1000,t+4000),false);
 assert.equal(extendedHistoryIsCurrent(t+998,1000,t+1100),false);
 assert.equal(extendedHistoryIsCurrent(null,1000,t+1100),false);
 assert.equal(extendedHistoryIsCurrent(t+999,0,t+1100),false);
 assert.equal(extendedHistoryIsCurrent(t+59999,60000,t+120000),true);
 assert.equal(extendedHistoryIsCurrent(t+59999,60000,t+122000),false);
});
