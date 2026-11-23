import assert from "node:assert/strict";
import test from "node:test";
import { readAssetCopilotQuestion, readAssetCopilotResponse } from "../src/domain/chart-copilot-intent.ts";
import { buildChartHistoricalProof } from "../src/domain/chart-historical-proof.ts";
import { synchronizedPaperPortfolio } from "../src/domain/chart-paper-portfolio.ts";
import { chartReturnRelationship, verifiedBtcReference } from "../src/domain/chart-asset-relationships.ts";
import { chartBookDepthReadout, chartTradeValueArea } from "../src/domain/chart-order-flow.ts";

const hour = 3600_000;
const origin = Date.UTC(2026, 0, 1);
const candle = (n, open, close = open) => ({
  openTime: origin + n * hour, closeTime: origin + (n + 1) * hour - 1,
  open, close, high: Math.max(open, close) * 1.001, low: Math.min(open, close) * .999,
  volume: 100, trades: 4,
});
const wave = (length) => Array.from({length}, (_, i) => {
  const price = 90 + 4 * Math.cos(i / 6) + i * .01;
  return candle(i, price, price + .02);
});

test("historical proof holds absolute nonoverlapping slots and excludes bars after the cutoff", () => {
  const rows = wave(500);
  const cut = rows[379].closeTime + 1;
  const proof = buildChartHistoricalProof(rows, "BTC", "1h", cut);
  assert.deepEqual(proof, buildChartHistoricalProof(rows.slice(0, 380), "BTC", "1h", cut));
  assert.equal(proof.lastClose, rows[379].closeTime);
  assert.equal(proof.earlier.checked + proof.later.checked, proof.observations.length);
  assert.ok(proof.earlier.setups > 0 && proof.later.setups > 0);
  for (const [n, row] of proof.observations.entries()) {
    assert.equal(row.end - row.origin, 12 * hour);
    if (n > 0) assert.equal(row.origin - proof.observations[n - 1].end, hour);
    if (row.confirmation !== null) assert.ok(row.confirmation > row.origin);
  }
  assert.equal(buildChartHistoricalProof(rows.slice(0, 119), "BTC", "1h", cut), null);

  const first = proof.observations[0];
  const gap = buildChartHistoricalProof(rows.filter(row => row.closeTime !== first.origin + 2 * hour), "BTC", "1h", cut);
  assert.equal(gap.observations[0].outcome, "GAP");
  assert.equal(gap.observations[0].confirmation, null);
  assert.equal(gap.observations[1].origin, proof.observations[1].origin);
});

test("future outcome prices cannot change the direction chosen at the forecast origin", () => {
  const rows = wave(500);
  const cut = rows.at(-1).closeTime + 1;
  const study = buildChartHistoricalProof(rows, "BTC", "1h", cut);
  const first = study.observations.find(row => row.direction);
  const altered = rows.map((row, index) => row.closeTime > first.origin && row.closeTime <= first.end
    ? candle(index, first.direction === "ABOVE" ? 200 : 20) : row);
  const alteredStudy = buildChartHistoricalProof(altered, "BTC", "1h", cut);
  assert.equal(alteredStudy.observations.find(row => row.origin === first.origin).direction, first.direction);
});

test("Paper aggregation requires all runs in the same minute and preserves holes", () => {
  const tick = (minute, equity, delay = 2000) => ({
    slot: new Date(origin + minute * 60_000).toISOString(),
    observed_at: new Date(origin + minute * 60_000 + delay).toISOString(), equity_usd: equity,
  });
  const runs = [
    {id:"a", strategy:"MOMENTUM", portfolio:{ticks:[tick(1,100),tick(2,120),tick(4,155),tick(5,280)]}},
    {id:"b", strategy:"BREAKOUT", portfolio:{ticks:[tick(1,90),tick(3,80),tick(4,75,6000),tick(5,200)]}},
  ];
  const report = synchronizedPaperPortfolio(runs, origin + 4 * 60_000 + 7000);
  assert.equal(report.runs, 2);
  assert.deepEqual(report.history.map(point=>point.equity), [190,230]);
  assert.equal(report.last.observedAt, origin + 4 * 60_000 + 6000);
  assert.equal(report.missing, 2);
  assert.deepEqual(report.contributions.map(value=>value.change), [55,-15]);
  assert.equal(synchronizedPaperPortfolio([...runs, {id:"c",strategy:"X",portfolio:{ticks:[tick(2,20)]}}], origin + 9 * 60_000), null);
  assert.equal(synchronizedPaperPortfolio([runs[0],runs[0]], origin + 9 * 60_000), null);
});

test("relationship matches venue and product, uses settled hourly log returns and rejects gaps", () => {
  const coin = {coin:"ETH",base:"ETH",quote:"USD",venue:"Hyperliquid",kind:"perp"};
  const spot = {coin:"@5",base:"BTC",quote:"USD",venue:"Hyperliquid",kind:"spot"};
  const btc = {...coin, coin:"BTC",base:"BTC"};
  assert.equal(verifiedBtcReference(coin,[spot,btc]), btc);
  assert.equal(verifiedBtcReference({...coin,dex:"xyz"},[spot,btc]), null);
  assert.equal(verifiedBtcReference(coin,[{...btc,venue:"Binance"}]), null);
  const a = wave(190);
  const b = a.map((row, i) => candle(i, row.close ** 2));
  const asOf = a[188].closeTime + 1;
  const relationship = chartReturnRelationship(a,b,asOf,168);
  assert.equal(relationship.samples,168);
  assert.ok(relationship.coefficient > .99999);
  assert.equal(relationship.last,a[188].closeTime);
  assert.equal(chartReturnRelationship(a,b.filter((_,i)=>i!==178),asOf,24),null);
});

test("Order Flow value area uses observed price rows and book pressure uses quote notional", () => {
  const measured = chartTradeValueArea([
    {price:100,buy:5,sell:0}, {price:105,buy:8,sell:12}, {price:106,buy:10,sell:0}, {price:109,buy:4,sell:0},
  ]);
  assert.equal(measured.poc,105);
  assert.equal(measured.low,105);
  assert.equal(measured.high,106);
  assert.equal(measured.coverage,30/39);
  const book = {bids:[{price:99,quoteNotional:300}], asks:[{price:101,quoteNotional:100}]};
  assert.deepEqual(chartBookDepthReadout(book), {bidLevels:1,askLevels:1,spread:2,spreadBps:200,imbalance:.5});
  assert.equal(chartBookDepthReadout({bids:book.asks,asks:book.bids}),null);
});

test("AI can route a bounded question but cannot supply prices, decisions or unsupported actions", () => {
  assert.equal(readAssetCopilotQuestion({question:"  Where is support?  "}), "Where is support?");
  assert.equal(readAssetCopilotQuestion({question:"x", portfolio:1000}), null);
  assert.equal(readAssetCopilotQuestion({question:"x".repeat(241)}), null);
  const provider = text => ({status:"completed",output:[{type:"message",role:"assistant",
    content:[{type:"output_text",text}]}]});
  assert.equal(readAssetCopilotResponse(provider('{"intent":"risk"}')), "risk");
  assert.equal(readAssetCopilotResponse(provider('{"intent":"buy"}')), null);
  assert.equal(readAssetCopilotResponse(provider('{"intent":"risk","price":99}')), null);
  assert.equal(readAssetCopilotResponse({...provider('{"intent":"risk"}'), status:"incomplete"}), null);
  assert.equal(readAssetCopilotResponse({status:"completed",output:[{type:"message",role:"assistant",content:[{type:"refusal",refusal:"No"}]}]}), null);
});
