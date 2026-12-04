import assert from "node:assert/strict";
import test from "node:test";
import { latestResearchClose, observeResearchMarket, RESEARCH_STEP, settleResearchMarket } from "../src/domain/charts-paper-research.ts";

const now = Date.UTC(2026,10,21,0,31);
const close = latestResearchClose(now);
const rows = slope => Array.from({length:80}, (_, i) => {
  const price = 100 + slope * i;
  const closeTime = close - (79-i)*RESEARCH_STEP;
  return {
    openTime: closeTime-RESEARCH_STEP+1, closeTime, open:price, high:price+.2,
    low:price-.2, close:price, volume:500, trades:100,
  };
});
const book = (symbol="BTC", ask=100.01, time=now) => ({
  symbol,time,bids:[{price:100,size:2,orders:1}],asks:[{price:ask,size:2,orders:1}],
});

test("paper research observes the latest settled market and names its regime and veto", () => {
  assert.equal(observeResearchMarket("BTC",rows(.2),book(),now)?.decision,"PAPER_LONG");
  assert.equal(observeResearchMarket("BTC",rows(0),book(),now)?.reason,"RANGE");
  assert.equal(observeResearchMarket("BTC",rows(-.2),book(),now)?.reason,"DOWN_TREND");
  assert.equal(observeResearchMarket("BTC",rows(.2),book("BTC",100.2),now)?.decision,"VETO");
  assert.equal(observeResearchMarket("BTC",rows(.2),book("ETH"),now),null);
  assert.equal(observeResearchMarket("BTC",rows(.2),book("BTC",100.01,now-16_000),now),null);
  assert.equal(observeResearchMarket("BTC",rows(.2).slice(0,-1),book(),now),null);
});

test("outcome uses an exact future candle with no backdated capture or forming bar", () => {
  const seed = observeResearchMarket("BTC",rows(.2),book(),now);
  assert.equal(seed.entry_ms,Date.UTC(2026,10,21,0,35));
  const record = {...seed,captured_at:new Date(now).toISOString()};
  const resultBar = {...rows(.2)[0],open:111,close:112,openTime:seed.entry_ms,closeTime:seed.entry_ms+RESEARCH_STEP-1};
  const ready = seed.entry_ms + RESEARCH_STEP + 2_000;
  assert.equal(settleResearchMarket(record,[resultBar],ready-1),null);
  assert.equal(settleResearchMarket(record,[{...resultBar,openTime:resultBar.openTime-1}],ready),null);
  assert.equal(settleResearchMarket({...record,captured_at:new Date(seed.entry_ms).toISOString()},[resultBar],ready),null);
  assert.deepEqual(settleResearchMarket(record,[resultBar],ready),{entry_price:111,exit_price:112});
});
