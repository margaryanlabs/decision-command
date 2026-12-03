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
    {status: "insufficient", calendar: "UTC_DAY", observations: 99, excludedIntervals: 0, missingMarks: 0});
});

test("NYSE close-to-close produces 100 samples from 101 session marks and preserves flow-adjusted tail values", () => {
  // Independent fixture for January 6 through June 2, 2025, including the January 9 closure.
  const closures = new Set(["2025-01-09", "2025-01-20", "2025-02-17", "2025-04-18", "2025-05-26"]);
  const entries = [];
  let nav = 100;
  for (let time = Date.UTC(2025, 0, 6); time <= Date.UTC(2025, 5, 2); time += 86_400_000) {
    const day = new Date(time);
    const label = day.toISOString().slice(0, 10);
    if (day.getUTCDay() === 0 || day.getUTCDay() === 6 || closures.has(label)) continue;
    const index = entries.length;
    const loss = index >= 1 && index <= 6 ? (7 - index) / 100 : 0;
    const flow = index === 1 ? 500 : 0;
    nav = nav * (1 - loss) + flow;
    entries.push([label, nav.toFixed(10), flow].join(","));
  }
  assert.equal(entries.length, 101);
  const performance = summarizePortfolioPerformance(valuations(...entries));
  const utc = historicalPortfolioTailRisk(performance);
  assert.equal(utc.status, "insufficient");
  assert.equal(utc.observations, 78);
  const nyse = historicalPortfolioTailRisk(performance, "XNYS");
  assert.equal(nyse.status, "ready");
  assert.deepEqual([nyse.firstDate, nyse.lastDate], ["2025-01-06", "2025-06-02"]);
  assert.deepEqual([nyse.observations, nyse.excludedIntervals, nyse.missingMarks], [100, 0, 0]);
  assert.ok(Math.abs(nyse.valueAtRisk - .01) < 1e-11);
  assert.ok(Math.abs(nyse.expectedShortfall - .04) < 1e-11);
  const omitted = summarizePortfolioPerformance(valuations(...entries.filter(line => !line.startsWith("2025-01-14,"))));
  assert.deepEqual(historicalPortfolioTailRisk(omitted, "XNYS"),
    {status: "insufficient", calendar: "XNYS", observations: 98, excludedIntervals: 1, missingMarks: 1});
});

test("scheduled holidays and the Carter closure preserve adjacency, including early closes", () => {
  for (const [before, after] of [
    ["2025-01-08", "2025-01-10"], // full special closure
    ["2026-11-25", "2026-11-27"], // Thanksgiving to early close
    ["2026-11-27", "2026-11-30"], // early close through the weekend
    ["2026-12-24", "2026-12-28"], // early close through Christmas
    ["2027-12-31", "2028-01-03"], // NYSE did not schedule a New Year closure here
  ]) {
    const performance = summarizePortfolioPerformance(valuations(before + ",100,0", after + ",99,0"));
    assert.deepEqual(historicalPortfolioTailRisk(performance, "XNYS"),
      {status: "insufficient", calendar: "XNYS", observations: 1, excludedIntervals: 0, missingMarks: 0});
  }
});

test("an omitted early-close mark is still a missing NYSE session and invalidates the interval", () => {
  const performance = summarizePortfolioPerformance(valuations("2026-11-25,100,0", "2026-11-30,93,0", "2026-12-01,101,0"));
  assert.deepEqual(historicalPortfolioTailRisk(performance, "XNYS"),
    {status: "insufficient", calendar: "XNYS", observations: 1, excludedIntervals: 1, missingMarks: 1});
});

test("calendar selection reports off-session marks and dates outside the verified NYSE range", () => {
  for (const [before, closed] of [["2025-01-08","2025-01-09"], ["2026-11-27","2026-11-28"]]) {
    const performance = summarizePortfolioPerformance(valuations(before + ",100,0", closed + ",99,0"));
    assert.deepEqual(historicalPortfolioTailRisk(performance, "XNYS"),
      {status: "non-session-mark", calendar: "XNYS", date: closed, observations: 0});
    assert.equal(historicalPortfolioTailRisk(performance).observations, 1);
  }
  const outside = summarizePortfolioPerformance(valuations("2028-12-29,100,0", "2029-01-02,99,0"));
  assert.deepEqual(historicalPortfolioTailRisk(outside, "XNYS"),
    {status: "calendar-out-of-range", calendar: "XNYS", observations: 0});
  assert.equal(historicalPortfolioTailRisk(outside).status, "insufficient");
});
