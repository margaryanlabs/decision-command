import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { decodeResearchCapture } from "../scripts/veto-strategy-research.mjs";
import { observeDonchianResearch } from "../src/domain/veto-charts-donchian-research.ts";
import {
  validateStrategies,
  VALIDATION_COST_PRESETS,
} from "../src/domain/veto-charts-v113-validation.ts";
import {
  createStrategyDatasetReceipt,
  buildStrategyResearchPassport,
  reviewStrategyResearchPromotion,
} from "../src/domain/veto-charts-strategy-passport.ts";
const hour = 3_600_000;
function captured(symbol = "BTC") {
  const capture = JSON.parse(
    readFileSync(
      new URL(
        `./fixtures/strategy-registry/hyperliquid-${symbol.toLowerCase()}-1h-20261111.json`,
        import.meta.url,
      ),
      "utf8",
    ),
  );
  return {
    capture,
    bars: decodeResearchCapture(capture, symbol),
    asOf: capture.request.req.endTime,
  };
}
function run(bars, asOf, symbol = "BTC", costs = VALIDATION_COST_PRESETS.base) {
  return validateStrategies(bars, { symbol, interval: "1h", asOf, costs, includeDonchian: true });
}
test("registered adapter rejects incompatible markets and timeframe rather than relabelling evidence", () => {
  const { bars, asOf } = captured();
  assert.equal(run(bars, asOf, "SOL").reason, "DONCHIAN_REQUIRES_BTC_ETH_1H");
  const source = Array.from({ length: 300 }, (_, i) => ({
    openTime: Date.UTC(2026, 0, 1) + i * 4 * hour,
    closeTime: Date.UTC(2026, 0, 1) + (i + 1) * 4 * hour - 1,
    open: 100,
    high: 101,
    low: 99,
    close: 100,
    volume: 10,
    trades: 1,
  }));
  // SYNTHETIC UNIT DATA: checks scope only, never profitability.
  assert.equal(
    validateStrategies(source, {
      symbol: "BTC",
      interval: "4h",
      asOf: source.at(-1).closeTime + 1,
      costs: VALIDATION_COST_PRESETS.base,
      includeDonchian: true,
    }).reason,
    "DONCHIAN_REQUIRES_BTC_ETH_1H",
  );
});
test("Donchian rejects unclosed, gapped and invalid OHLCV instead of manufacturing a signal", () => {
  const { bars } = captured(),
    history = bars.slice(0, 120),
    at = history.at(-1).closeTime + 1;
  assert.equal(observeDonchianResearch(history, at - 1).action, "VETO");
  assert.equal(observeDonchianResearch(history.slice(0, 60), at).action, "INSUFFICIENT_EVIDENCE");
  for (const change of [
    (b) => b.splice(40, 1),
    (b) => {
      b[50].volume = NaN;
    },
    (b) => {
      b[60].high = 0;
    },
  ]) {
    const bad = structuredClone(history);
    change(bad);
    assert.equal(observeDonchianResearch(bad, at).action, "VETO");
  }
});
test("confirmed breakout excludes both confirmation bars and cannot inspect subsequent candles", () => {
  const { bars } = captured("ETH");
  const index = bars.findIndex(
    (b, i) =>
      i >= 85 && observeDonchianResearch(bars.slice(0, i + 1), b.closeTime + 1).action === "LONG",
  );
  assert.ok(index >= 85, "recorded ETH history contains a source-confirmed signal");
  const history = bars.slice(0, index + 1),
    at = history.at(-1).closeTime + 1;
  const observation = observeDonchianResearch(history, at);
  assert.equal(observation.channelHigh, Math.max(...history.slice(-22, -2).map((b) => b.high)));
  const unconfirmed = structuredClone(history);
  const prev = unconfirmed.at(-2);
  prev.close = observation.channelHigh;
  prev.low = Math.min(prev.low, prev.close);
  prev.high = Math.max(prev.high, prev.close);
  assert.notEqual(observeDonchianResearch(unconfirmed, at).action, "LONG");
  assert.equal(observeDonchianResearch(bars.slice(0, index + 2), at).action, "VETO");
  assert.equal(observation.authorizesTrade, false);
});
test("changing later candles never changes earlier Donchian folds; entries follow CLOSED signals", () => {
  const { bars, asOf } = captured("ETH"),
    before = run(bars, asOf, "ETH");
  const changed = structuredClone(bars),
    lastClosed = changed.findLast((b) => b.closeTime < asOf);
  lastClosed.close *= 1.1;
  lastClosed.high = Math.max(lastClosed.high, lastClosed.close);
  const after = run(changed, asOf, "ETH");
  const a = before.results.find((r) => r.strategy === "DONCHIAN_20"),
    b = after.results.find((r) => r.strategy === "DONCHIAN_20");
  assert.deepEqual(a.folds.slice(0, 2), b.folds.slice(0, 2));
  assert.ok(a.trades.length > 0);
  for (const t of a.trades) {
    const i = bars.findIndex((bar) => bar.openTime === t.entryAt),
      signalBar = bars[i - 1];
    assert.ok(signalBar.closeTime < t.entryAt);
    assert.equal(observeDonchianResearch(bars.slice(0, i), t.entryAt).action, "LONG");
    assert.equal(
      t.entryPrice,
      bars[i].open * (1 + VALIDATION_COST_PRESETS.base.slippageBps / 10000),
    );
  }
});
test("real recorded gains and losses survive all three cost scenarios; samples stay insufficient", async () => {
  for (const symbol of ["BTC", "ETH"]) {
    const { bars, asOf } = captured(symbol);
    const receipt = await createStrategyDatasetReceipt(bars, {
      source: "HYPERLIQUID_PUBLIC_INFO",
      symbol,
      interval: "1h",
      asOf,
    });
    const passports = await Promise.all(Object.values(VALIDATION_COST_PRESETS).map((costs) =>
      buildStrategyResearchPassport(run(bars, asOf, symbol, costs), receipt,{candles:bars}),
    ));
    assert.ok(
      passports.every(
        (p) =>
          p.state === "HISTORICAL_DESCRIPTIVE" && p.blockers.includes("INSUFFICIENT_TRADE_SAMPLE"),
      ),
    );
    assert.ok(passports[0].results.netUsd > passports[1].results.netUsd);
    assert.ok(passports[1].results.netUsd > passports[2].results.netUsd);
    passports.forEach((p, i) => {
      assert.deepEqual(p.assumptions.costs, Object.values(VALIDATION_COST_PRESETS)[i]);
      assert.equal(p.assumptions.fundingMethod, "FLAT_ASSUMPTION");
      assert.equal(p.assumptions.usesRealFunding, false);
    });
    assert.equal(passports[0].results.netUsd > 0, symbol === "ETH");
    assert.ok(
      passports[0].results.folds.some((f) => f.returnPct < 0),
      "losing folds are retained for both assets",
    );
    for (const p of passports)
      for (const target of ["OOS_VALIDATED", "SHADOW", "FORWARD_PAPER", "QUALIFIED"]) {
        const gate = reviewStrategyResearchPromotion(p, target);
        assert.equal(gate.allowed, false);
        assert.equal(gate.authorizesTrade, false);
        assert.ok(gate.reasons.includes("NO_INDEPENDENT_OOS"));
        assert.equal(p.forwardPaperPlan.canStart, false);
        assert.equal(p.forwardPaperPlan.workerStrategy, null);
      }
  }
});
test("receipt binds exact data/as-of and synthetic unit data cannot become real-market evidence", async () => {
  const { bars, asOf } = captured(),
    input = { source: "HYPERLIQUID_PUBLIC_INFO", symbol: "BTC", interval: "1h", asOf };
  const receipt = await createStrategyDatasetReceipt(bars, input),
    report = run(bars, asOf);
  const altered = structuredClone(bars);
  altered[50].volume += 1;
  assert.notEqual(receipt.sha256, (await createStrategyDatasetReceipt(altered, input)).sha256);
  for (const bad of [
    { ...receipt, symbol: "ETH" },
    { ...receipt, asOf: asOf + 1 },
    { ...receipt, sha256: "x" },
    { ...receipt, source: "SYNTHETIC_UNIT_TEST" },
  ]) {
    const p = await buildStrategyResearchPassport(report, bad,{candles:bars});
    assert.equal(p.state, "WITHHELD");
    assert.equal(p.results, null);
  }
});
test("corrupted capture identity, fees, aggregates and matched controls fail closed", async () => {
  const { capture, bars, asOf } = captured();
  const bad = structuredClone(capture);
  bad.rows[0].s = "ETH";
  assert.throws(() => decodeResearchCapture(bad, "BTC"));
  const receipt = await createStrategyDatasetReceipt(bars, {
    source: "HYPERLIQUID_PUBLIC_INFO",
    symbol: "BTC",
    interval: "1h",
    asOf,
  });
  for (const corrupt of [
    (r) => {
      r.results = r.results.filter((x) => x.strategy !== "BUY_HOLD");
    },
    (r) => {
      r.strategyVersions.DONCHIAN_20 = "OTHER_VERSION";
    },
    (r) => {
      r.results.find((x) => x.strategy === "DONCHIAN_20").sumNetUsd += 100;
    },
    (r) => {
      r.results.find((x) => x.strategy === "DONCHIAN_20").feesUsd = -1;
    },
  ]) {
    const report = run(bars, asOf);
    corrupt(report);
    assert.equal((await buildStrategyResearchPassport(report, receipt,{candles:bars})).state, "WITHHELD");
  }
});
