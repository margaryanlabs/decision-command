import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parsePublicSpotCandles, parsePublicSpotUniverse, PUBLIC_SPOT_INTERVAL_MINUTES,
} from "../src/domain/veto-public-venue-candles.ts";

const start=Math.floor(Date.UTC(2026,10,20,0,0,0)/1000);
const now=(start+31*3600)*1000;
const btcKraken={symbol:"BTC",venue:"kraken",pairId:"XBTUSD",krakenResponseKey:"XXBTZUSD"};
const btcCoinbase={symbol:"BTC",venue:"coinbase",pairId:"BTC-USD"};
const krakenRows=()=>Array.from({length:30},(_,i)=>[
  start+i*3600,String(100+i),String(102+i),String(99+i),
  String(101+i),"100",String(i),5,
]);
const coinbaseRows=()=>Array.from({length:30},(_,i)=>[
  start+i*3600,99+i,102+i,100+i,101+i,i,
]).reverse();
const payload=rows=>({error:[],result:{"XXBTZUSD":rows,last:0}});

test("instrument discovery accepts every listed USD spot pair, not a three-symbol whitelist",()=>{
  const coinbase=[
    {id:"BTC-USD",base_currency:"BTC",quote_currency:"USD",status:"online"},
    {id:"DOGE-USD",base_currency:"DOGE",quote_currency:"USD",status:"online"},
    {id:"LINK-USD",base_currency:"LINK",quote_currency:"USD",status:"online"},
    {id:"ADA-USD",base_currency:"ADA",quote_currency:"USD",status:"online"},
    {id:"AVAX-USD",base_currency:"AVAX",quote_currency:"USD",status:"online"},
    {id:"PEPE-USDT",base_currency:"PEPE",quote_currency:"USDT",status:"online"},
    {id:"XRP-USD",base_currency:"XRP",quote_currency:"USD",status:"offline"},
  ];
  const parsed=parsePublicSpotUniverse(coinbase,"coinbase");
  assert.deepEqual(parsed.map(pair=>pair.symbol),["ADA","AVAX","BTC","DOGE","LINK"]);
  assert.equal(parsed.find(p=>p.symbol==="DOGE")?.pairId,"DOGE-USD");
  assert.ok(!parsed.some(p=>p.pairId.endsWith("USDT")));
  assert.equal(PUBLIC_SPOT_INTERVAL_MINUTES["4h"],240);
});
test("Kraken official AssetPairs validates exact USD spot instrument and rejects other quotes",()=>{
  const kraken={
    error:[],result:{
      XXBTZUSD:{altname:"XBTUSD",wsname:"XBT/USD",status:"online"},
      XETHZUSD:{altname:"ETHUSD",wsname:"ETH/USD",status:"online"},
      XADAZUSD:{altname:"ADAUSD",wsname:"ADA/USD",status:"online"},
      XDOTZEUR:{altname:"DOTEUR",wsname:"DOT/EUR",status:"online"},
      XBUSDTZUSD:{altname:"USDTUSD",wsname:"USDT/USD",status:"cancel_only"},
    },
  };
  const parsed=parsePublicSpotUniverse(kraken,"kraken");
  assert.deepEqual(parsed.map(pair=>pair.symbol),["ADA","BTC","ETH"]);
  assert.equal(parsed.find(pair=>pair.symbol==="BTC")?.krakenResponseKey,"XXBTZUSD");
});
test("Kraken OHLC matches exactly resolved listing, preserves source OHLC & zero volume",()=>{
  const points=parsePublicSpotCandles(payload(krakenRows()),btcKraken,"1h",now);
  assert.equal(points.length,30);
  assert.equal(points[0].open,100);
  assert.equal(points[0].close,101);
  assert.equal(points[0].volume,0);
});
test("Coinbase descending bars sort, and non-completed bar is excluded",()=>{
  const points=parsePublicSpotCandles([...coinbaseRows(),[start+31*3600,99,102,100,101,1]],
    btcCoinbase,"1h",now);
  assert.equal(points.length,30);
  assert.equal(points[0].close,101);
  assert.equal(points[0].volume,0);
  assert.ok(points.every((p,i)=>!i||p.timeMs>points[i-1].timeMs));
});
test("Coinbase four-hour bars are aggregated only from complete, aligned native hourly candles",()=>{
  const rows=Array.from({length:92},(_,i)=>[start+i*3600,99+i,102+i,100+i,101+i,1]);
  const points=parsePublicSpotCandles(rows.reverse(),btcCoinbase,"4h",(start+94*3600)*1000);
  assert.equal(points.length,23);
  assert.equal(points[0].open,100);
  assert.equal(points[0].close,104);
  assert.equal(points[0].volume,4);
  assert.equal(points[0].high,105);
  assert.equal(points[1].timeMs-points[0].timeMs,4*3600*1000);
});
test("Kraken response mismatches and duplicated bars are not accepted",()=>{
  assert.throws(()=>parsePublicSpotCandles({error:[],result:{"ETHUSD":krakenRows(),last:0}},
    btcKraken,"1h",now),/VENUE_PAIR_MISMATCH/);
  const duplicated=krakenRows();duplicated[15]=duplicated[14]!.slice();
  assert.throws(()=>parsePublicSpotCandles(payload(duplicated),btcKraken,"1h",now),/VENUE_DUPLICATE_CANDLE/);
});
test("Malformed prices, stale observations and incomplete samples fail",()=>{
  const bad=coinbaseRows();bad[0]![2]=0;
  assert.throws(()=>parsePublicSpotCandles(bad,btcCoinbase,"1h",now),/INVALID_VENUE_CANDLE/);
  assert.throws(()=>parsePublicSpotCandles(coinbaseRows(),btcCoinbase,"1h",now+24*3600_000),/VENUE_HISTORY_STALE/);
  assert.throws(()=>parsePublicSpotCandles(coinbaseRows().slice(0,10),btcCoinbase,"1h",now),/VENUE_HISTORY_INSUFFICIENT/);
});
test("market directory and OHLC endpoints are read-only; no secret keys or order execution",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const api=read("src/routes/api.charts-public-crypto.ts");
  const directory=read("src/routes/api.charts-public-crypto-universe.ts");
  const source=read("src/lib/veto-public-venue-research.server.ts");
  const ui=read("src/components/markets/veto-multi-asset-research.tsx");
  assert.match(api,/GET:/);
  assert.match(directory,/GET:/);
  assert.doesNotMatch(api+directory,/POST:|executeOrder|sendOrder/);
  assert.match(source,/https:\/\/api\.kraken\.com/);
  assert.match(source,/https:\/\/api\.exchange\.coinbase\.com/);
  assert.match(source,/AssetPairs/);
  assert.match(source,/products/);
  assert.match(ui,/\/api\/charts-public-crypto-universe/);
  assert.match(ui,/\/api\/charts-public-crypto/);
  assert.doesNotMatch(source,/PUBLIC_SPOT_PAIRS/);
});
