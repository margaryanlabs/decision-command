import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  parsePublicSpotCandles, PUBLIC_SPOT_PAIRS, PUBLIC_SPOT_INTERVAL_MINUTES,
} from "../src/domain/veto-public-venue-candles.ts";

const start = Math.floor(Date.UTC(2026,10,20,0,0,0)/1000);
const now = (start+31*3600)*1000;
const krakenRows = () => Array.from({length:30}, (_,i) => [
  start+i*3600, String(100+i),String(102+i),String(99+i),
  String(101+i),"100",String(i),5,
]);
const coinbaseRows = () => Array.from({length:30}, (_,i) => [
  start+i*3600,99+i,102+i,100+i,101+i,i,
]).reverse();
const payload = rows => ({error:[],result:{"XXBTZUSD":rows,last:0}});

test("USD spot pair IDs are explicit and do not use stablecoin or perp substitutes", () => {
  assert.deepEqual(Object.keys(PUBLIC_SPOT_PAIRS).sort(),["BTC","ETH","SOL"]);
  assert.equal(PUBLIC_SPOT_PAIRS.BTC.coinbase,"BTC-USD");
  assert.equal(PUBLIC_SPOT_PAIRS.BTC.kraken,"XBTUSD");
  assert.equal(PUBLIC_SPOT_INTERVAL_MINUTES["4h"],240);
});
test("Kraken 1h bars retain exact source OHLC and zero volume", () => {
  const points = parsePublicSpotCandles(payload(krakenRows()),"kraken","BTC","1h",now);
  assert.equal(points.length,30);
  assert.equal(points[0].open,100);
  assert.equal(points[0].close,101);
  assert.equal(points[0].volume,0);
  assert.ok(points[29].timeMs > points[0].timeMs);
});
test("Coinbase descending bars sorted and non-completed bar excluded", () => {
  const points = parsePublicSpotCandles([...coinbaseRows(),[start+31*3600,99,102,100,101,1]],
    "coinbase","BTC","1h",now);
  assert.equal(points.length,30);
  assert.equal(points[0].close,101);
  assert.equal(points[0].volume,0);
  assert.ok(points.every((point,i) => !i || point.timeMs>points[i-1].timeMs));
});
test("Coinbase 4h aggregation uses only complete aligned groups of four actual hourly bars",()=>{
  const rows=Array.from({length:92},(_,i)=>[start+i*3600,99+i,102+i,100+i,101+i,1]);
  const points=parsePublicSpotCandles(rows.reverse(),"coinbase","BTC","4h",(start+94*3600)*1000);
  assert.equal(points.length,23);
  assert.equal(points[0].open,100);
  assert.equal(points[0].close,104);
  assert.equal(points[0].volume,4);
  assert.equal(points[0].high,105);
  assert.equal(points[1].timeMs-points[0].timeMs,4*3600*1000);
});
test("Different venue pair and duplicate candles cannot be accepted", () => {
  assert.throws(() => parsePublicSpotCandles({error:[],result:{"ETHUSD":krakenRows(),last:0}},
    "kraken","BTC","1h",now),/VENUE_PAIR_MISMATCH/);
  const duplicated=krakenRows();
  duplicated[15]=duplicated[14]!.slice();
  assert.throws(()=>parsePublicSpotCandles(payload(duplicated),"kraken","BTC","1h",now),
    /VENUE_DUPLICATE_CANDLE/);
});
test("Malformed prices, stale observations and partial sample fail",()=>{
  const malformed=coinbaseRows();
  malformed[0]![2]=0;
  assert.throws(()=>parsePublicSpotCandles(malformed,"coinbase","BTC","1h",now),
    /INVALID_VENUE_CANDLE/);
  assert.throws(()=>parsePublicSpotCandles(coinbaseRows(),"coinbase","BTC","1h",now+24*3600_000),
    /VENUE_HISTORY_STALE/);
  assert.throws(()=>parsePublicSpotCandles(coinbaseRows().slice(0,10),"coinbase","BTC","1h",now),
    /VENUE_HISTORY_INSUFFICIENT/);
});
test("public crypto route only reads and does not expose private broker/market API keys",()=>{
  const read = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const api = read("src/routes/api.charts-public-crypto.ts");
  const source = read("src/lib/veto-public-venue-research.server.ts");
  const ui = read("src/components/markets/veto-multi-asset-research.tsx");
  assert.match(api,/GET:/);
  assert.doesNotMatch(api,/POST:|executeOrder|sendOrder/);
  assert.match(source,/https:\/\/api\.kraken\.com/);
  assert.match(source,/https:\/\/api\.exchange\.coinbase\.com/);
  assert.match(ui,/\/api\/charts-public-crypto/);
  assert.match(ui,/KRAKEN \/ USD SPOT/);
});