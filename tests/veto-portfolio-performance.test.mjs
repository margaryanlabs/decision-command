import assert from "node:assert/strict";
import test from "node:test";
import { summarizePortfolioPerformance } from "../src/domain/veto-portfolio-performance.ts";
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
