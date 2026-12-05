import assert from "node:assert/strict";
import test from "node:test";
import {
  PORTFOLIO_BENCHMARK_HEADER, comparePortfolioBenchmark, historicalPortfolioTailRisk, summarizePortfolioPerformance,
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

function monthlyComparison(returns, { staleMonth = -1, omitMonth = -1, partial = false } = {}) {
  const book = [];
  const index = [];
  let value = 1000;
  for (let month = 0; month <= returns.length; month++) {
    const end = new Date(Date.UTC(2024, month + 1, 0));
    if (staleMonth === month) end.setUTCDate(end.getUTCDate() - 8);
    const date = end.toISOString().slice(0, 10);
    const flow = month === 0 ? 0 : 100;
    if (month > 0) value = value * (1 + returns[month - 1]) + flow;
    book.push(`${date},${value.toFixed(10)},${flow}`);
    if (omitMonth !== month) index.push(`${date},100,EUR`);
  }
  if (partial) {
    book.push("2025-02-26,1200,0");
    index.push("2025-02-26,100,EUR");
  }
  return comparePortfolioBenchmark(summarizePortfolioPerformance(valuations(...book)), benchmark(...index), "EUR");
}

test("uses sample tracking error and an arithmetic information ratio over 12 full months", () => {
  const returns = Array.from({ length: 12 }, (_, i) => i % 2 === 0 ? .01 : .03);
  const { risk } = monthlyComparison(returns, { partial: true });
  assert.equal(risk.status, "ready");
  assert.deepEqual([risk.start, risk.end, risk.months], ["2024-01-31", "2025-01-31", 12]);
  const expected = Math.sqrt(12 * .0012 / 11);
  assert.ok(Math.abs(risk.trackingError - expected) < 1e-12);
  assert.ok(Math.abs(risk.informationRatio - .24 / expected) < 1e-11);
});

test("skips incomplete months and stops at stale or missing monthly matches", () => {
  const returns = Array(12).fill(.01);
  assert.deepEqual(monthlyComparison(returns, { staleMonth: 4 }).risk, { status: "insufficient", months: 7 });
  assert.deepEqual(monthlyComparison(returns, { omitMonth: 5 }).risk, { status: "insufficient", months: 6 });
  assert.deepEqual(monthlyComparison(returns.slice(1)).risk, { status: "insufficient", months: 11 });
});

test("constant monthly active return has zero tracking error and undefined information ratio", () => {
  const { risk } = monthlyComparison(Array(12).fill(.01));
  assert.equal(risk.status, "ready");
  assert.equal(risk.trackingError, 0);
  assert.equal(risk.informationRatio, null);
});

test("historical tail risk uses equally timed returns and excludes external flows", () => {
  const start = Date.UTC(2025, 0, 1);
  const entries = ["2025-01-01,100,0"];
  let previous = 100;
  for (let day = 1; day <= 100; day++) {
    const loss = day <= 6 ? (7 - day) / 100 : 0;
    const flow = day === 1 ? 500 : 0;
    previous = previous * (1 - loss) + flow;
    const date = new Date(start + day * 86_400_000).toISOString().slice(0, 10);
    entries.push(date + "," + previous.toFixed(8) + "," + flow);
  }
  entries.push("2025-04-15,10,0");
  const risk = historicalPortfolioTailRisk(summarizePortfolioPerformance(valuations(...entries)));
  assert.equal(risk.status, "ready");
  assert.equal(risk.observations, 100);
  assert.equal(risk.firstDate, "2025-01-01");
  assert.equal(risk.lastDate, "2025-04-11");
  assert.equal(risk.confidence, .95);
  assert.ok(Math.abs(risk.valueAtRisk - .01) < 1e-10);
  assert.ok(Math.abs(risk.expectedShortfall - .04) < 1e-10);
  assert.deepEqual(historicalPortfolioTailRisk(summarizePortfolioPerformance(valuations(...entries.slice(0, 100)))),
    {status: "insufficient", observations: 99});
});

test("A positive residual after a near-total loss may recover without a false full-loss error",()=>{
 const result=summarizePortfolioPerformance(valuations("2025-01-01,1000000000000000,0","2025-01-02,0.000000000001,0","2025-01-03,1000000000000000,0"));
 assert.equal(result.history[0].periodReturn,-1);
 assert.ok(result.history[0].grossReturnFactor>0);
 assert.ok(Math.abs(result.timeWeightedReturn)<1e-12);
 assert.equal(result.maxDrawdown,1);
 assert.throws(()=>summarizePortfolioPerformance(valuations("2025-01-01,100,0","2025-01-02,0,0","2025-01-03,100,0")),/RETURN_AFTER_FULL_LOSS/);
});
test("Monthly benchmark risk retains a finite log index after near-total loss and recovery",()=>{
 const book=[],levels=[];
 for(let i=0;i<=12;i++){
  const date=new Date(Date.UTC(2024,i+1,0)).toISOString().slice(0,10);
  book.push(date+","+(i===1?"0.000000000001":"1000000000000000")+",0");
  levels.push(date+",100,USD");
 }
 const p=summarizePortfolioPerformance(valuations(...book));
 const r=comparePortfolioBenchmark(p,benchmark(...levels),"USD");
 assert.equal(r.risk.status,"ready");
 assert.equal(r.risk.months,12);
 assert.ok(Number.isFinite(r.risk.trackingError));
 assert.ok(Number.isFinite(r.risk.informationRatio));
 assert.ok(Math.abs(p.timeWeightedReturn)<1e-12);
});
