import assert from "node:assert/strict";
import test from "node:test";
import {
  PORTFOLIO_BENCHMARK_HEADER, comparePortfolioBenchmark, summarizePortfolioPerformance,
} from "../src/domain/veto-portfolio-performance.ts";
const valuations = (...lines) => ["date,value,external_flow", ...lines].join("\n");

test("external contributions never look like investment gains", () => {
  const result = summarizePortfolioPerformance(valuations("2024-01-01,100,0", "2024-07-01,200,100", "2025-01-01,200,0"));
  assert.equal(result.timeWeightedReturn, 0);
  assert.ok(Math.abs(result.moneyWeightedReturn) < 1e-12);
  assert.equal(result.netPerformance, 0);
  assert.equal(result.netFlows, 100);
});
test("independent golden case separates TWR, investor return and NAV drawdown", () => {
  const result = summarizePortfolioPerformance(valuations("2025-01-01,100,0", "2025-01-02,210,100", "2025-01-03,189,0"));
  assert.ok(Math.abs(result.timeWeightedReturn + .01) < 1e-12);
  assert.ok(Math.abs(result.moneyWeightedReturn - ((Math.sqrt(8.56) - 1) / 2) ** 2 + 1) < 1e-12);
  assert.ok(Math.abs(result.maxDrawdown - .1) < 1e-12);
  assert.equal(result.netPerformance, -11);
});
test("invalid periods and ambiguous money-weighted returns are handled explicitly", () => {
  assert.throws(() => summarizePortfolioPerformance(valuations("2024-02-30,100,0", "2024-03-01,90,0")), /INVALID_DATE/);
  assert.throws(() => summarizePortfolioPerformance(valuations("2024-03-01,100,0", "2024-03-01,90,0")), /DATES_MUST_INCREASE/);
  const result = summarizePortfolioPerformance(valuations("2024-01-01,100,0", "2024-04-01,50,-40", "2024-07-01,100,50", "2025-01-01,90,0"));
  assert.equal(result.moneyWeightedReturn, null);
});

const example = summarizePortfolioPerformance(valuations(
  "2025-01-02,1000,0", "2025-01-03,1500,400", "2025-01-06,1650,0",
));
const benchmark = (...lines) => [PORTFOLIO_BENCHMARK_HEADER, ...lines].join("\n");

test("benchmark excess return compares the same holding period with the portfolio TWR", () => {
  const result = comparePortfolioBenchmark(example, benchmark(
    "2025-01-02,100,EUR", "2025-01-03,104,EUR", "2025-01-06,108,EUR",
  ), "EUR");
  assert.ok(Math.abs(result.benchmarkReturn - .08) < 1e-12);
  assert.ok(Math.abs(result.excessReturn - .13) < 1e-12);
  assert.deepEqual([result.matchedDates, result.valuationDates], [3, 3]);
  assert.ok(Math.abs(result.points[1].cumulativeReturn - .04) < 1e-12);
});

test("uses only exact matches and requires benchmark levels on both endpoints", () => {
  const result = comparePortfolioBenchmark(example, benchmark(
    "2025-01-01,200,EUR", "2025-01-02,100,EUR", "2025-01-04,1000,EUR", "2025-01-06,90,EUR", "2025-01-07,1,EUR",
  ), "EUR");
  assert.deepEqual([result.matchedDates, result.valuationDates], [2, 3]);
  assert.deepEqual(result.points.map(point => point.timeMs),
    ["2025-01-02", "2025-01-06"].map(date => Date.parse(date + "T00:00:00Z")));
  assert.ok(Math.abs(result.benchmarkReturn + .1) < 1e-12);
  assert.throws(() => comparePortfolioBenchmark(example, benchmark(
    "2025-01-01,100,EUR", "2025-01-06,108,EUR",
  ), "EUR"), /MISSING_BENCHMARK_ENDPOINTS/);
});

test("rejects mixed currency, duplicate dates, zero levels and invalid dates", () => {
  const open = "2025-01-02,100,EUR";
  for (const [row, code] of [
    ["2025-01-06,108,USD", "BENCHMARK_CURRENCY_MISMATCH"],
    ["2025-01-02,108,EUR", "DATES_MUST_INCREASE"],
    ["2025-01-06,0,EUR", "INVALID_BENCHMARK_LEVEL"],
    ["2025-04-31,108,EUR", "INVALID_DATE"],
    ["2025-01-06,1e2,EUR", "INVALID_AMOUNT"],
  ]) {
    assert.throws(() => comparePortfolioBenchmark(example, benchmark(open, row), "EUR"), { message: code });
  }
});
