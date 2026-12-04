import assert from "node:assert/strict";
import test from "node:test";
import { currentHyperliquidCandle, candleOpenAt } from "../src/data/market/chart-open-candle.ts";
import { AUTO_CHART_INTERVALS } from "../src/domain/auto-chart-analysis.ts";

const now = Date.UTC(2026, 10, 20, 23, 53, 43);
function bar(symbol = "BTC", interval = "1d", nowAt = now) {
  const start = candleOpenAt(nowAt, interval);
  return {s:symbol,i:interval,t:start,T:start+AUTO_CHART_INTERVALS[interval]-1,
    o:"61000",h:"61990",l:"58997",c:"59004.5",v:"893.3831",n:939};
}

test("project the exchange's exact forming bar for each terminal interval", () => {
  for (const interval of ["5m", "15m", "1h", "4h", "1d"]) {
    const provider = bar("BTC", interval);
    const frame = {channel: "candle", data: [bar("ETH", interval), provider]};
    assert.deepEqual(currentHyperliquidCandle(frame,"BTC",interval,now), {
      openTime:provider.t,closeTime:provider.T,open:61000,high:61990,low:58997,
      close:59004.5,volume:893.3831,trades:939,
    });
  }
});

test("reject wrong market, wrong interval, completed, malformed and synthetic candles", () => {
  for (const data of [
    bar("@107"),bar("BTC","1h"),bar("BTC","1d",now-86_400_000),
    {...bar(),T:now},{...bar(),v:null},{...bar(),c:"62000"},
    {...bar(),l:"Infinity"},{...bar(),n:-1},
  ]) assert.equal(currentHyperliquidCandle({channel:"candle",data},"BTC","1d",now),null);
  assert.equal(currentHyperliquidCandle({channel:"allMids",data:{mids:{BTC:"59000.50"}}},
    "BTC","1d",now),null);
  const first = bar("@107");
  assert(currentHyperliquidCandle({channel:"candle",data:first},"@107","1d",now));
  assert.equal(currentHyperliquidCandle({channel:"candle",data:first},"BTC","1d",now),null);
});
