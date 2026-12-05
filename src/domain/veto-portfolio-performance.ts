/** Daily portfolio valuations in one reporting currency, observed after external flows. */
export type PortfolioValuation = {
  date: string;
  timeMs: number;
  value: number;
  externalFlow: number;
};

const DAY_MS = 86_400_000;
const MAX_ROWS = 3_661;
export const MAX_PORTFOLIO_PERFORMANCE_INPUT = 220_000;
export const PORTFOLIO_BENCHMARK_HEADER = "date,total_return_index,currency";
export const MIN_MONTHLY_RISK_RETURNS = 12;
const AMOUNT = /^[+-]?(?:\d+)(?:\.\d{1,12})?$/;
const DECIMAL_LIMIT = 1e15;
const amount = (raw: string | undefined) => {
  if (raw === undefined || !AMOUNT.test(raw)) throw Error("INVALID_AMOUNT");
  const value = Number(raw);
  if (!Number.isFinite(value) || Math.abs(value) > DECIMAL_LIMIT) throw Error("INVALID_AMOUNT");
  return value;
};

function portfolioDate(date: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("INVALID_DATE");
  const timeMs = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(timeMs) || new Date(timeMs).toISOString().slice(0, 10) !== date) throw Error("INVALID_DATE");
  return timeMs;
}

export function parsePortfolioValuations(input: string): PortfolioValuation[] {
  if (input.length > MAX_PORTFOLIO_PERFORMANCE_INPUT) throw Error("INPUT_TOO_LARGE");
  const lines = input.replace(/^\ufeff/, "").trim().split(/\r?\n/);
  if (lines[0]?.trim().toLowerCase() !== "date,value,external_flow") throw Error("INVALID_HEADER");
  if (lines.length < 3 || lines.length > MAX_ROWS + 1) throw Error("INVALID_OBSERVATION_COUNT");
  const rows: PortfolioValuation[] = [];
  for (const line of lines.slice(1)) {
    const fields = line.split(",").map(field => field.trim());
    const [date, rawValue, rawFlow] = fields;
    if (fields.length !== 3 || !date) throw Error("INVALID_DATE");
    const timeMs = portfolioDate(date);
    if (rows.length && rows.at(-1)!.timeMs >= timeMs) throw Error("DATES_MUST_INCREASE");
    const value = amount(rawValue);
    const externalFlow = amount(rawFlow);
    if (value < 0 || value - externalFlow < 0) throw Error("INVALID_VALUATION");
    if (!rows.length && (externalFlow !== 0 || value <= 0)) throw Error("INVALID_OPENING_MARK");
    rows.push({ date, timeMs, value, externalFlow });
  }
  return rows;
}

/** Solve only conventional cash-flow streams, which have a unique money-weighted solution. */
function moneyWeightedReturn(rows: readonly PortfolioValuation[]): number | null {
  const start = rows[0]!;
  const end = rows.at(-1)!;
  const duration = end.timeMs - start.timeMs;
  const flows = [
    { time: 0, amount: -start.value },
    ...rows.slice(1, -1).map(row => ({ time: (row.timeMs - start.timeMs) / duration, amount: -row.externalFlow })),
    { time: 1, amount: end.value - end.externalFlow },
  ].filter(flow => flow.amount !== 0);
  const changes = flows.slice(1).filter((flow, index) => Math.sign(flow.amount) !== Math.sign(flows[index]!.amount)).length;
  if (changes !== 1) return null;
  // Solve for log(1 + holding-period return). Normalize the discount factors to avoid overflow.
  const residual = (rate: number) => flows.reduce((total, flow) =>
    total + flow.amount * Math.exp(-flow.time * rate - Math.max(0, -rate)), 0);
  let low = -30;
  let high = 30;
  if (residual(low) <= 0 || residual(high) >= 0) return null;
  for (let step = 0; step < 110; step++) {
    const middle = (low + high) / 2;
    if (residual(middle) > 0) low = middle;
    else high = middle;
  }
  return Math.expm1((low + high) / 2);
}

export function summarizePortfolioPerformance(input: string) {
  const rows = parsePortfolioValuations(input);
  const start = rows[0]!;
  const end = rows.at(-1)!;
  let index = 1;
  let peak = 1;
  let maxDrawdown = 0;
  let netFlows = 0;
  const history = rows.slice(1).map((row, position) => {
    const previous = rows[position]!;
    if (previous.value === 0 || index === 0) throw Error("RETURN_AFTER_FULL_LOSS");
    // Preserve a positive growth factor even when its displayed return rounds to -1.
    const growthFactor = (row.value - row.externalFlow) / previous.value;
    const periodReturn = growthFactor - 1;
    index *= growthFactor;
    if (!Number.isFinite(index) || (growthFactor > 0 && index === 0)) throw Error("RETURN_RANGE_EXCEEDED");
    peak = Math.max(peak, index);
    maxDrawdown = Math.max(maxDrawdown, 1 - index / peak);
    netFlows += row.externalFlow;
    return { ...row, periodReturn, cumulativeReturn: index - 1 };
  });
  return {
    openDate: start.date,
    closeDate: end.date,
    openingValue: start.value,
    closingValue: end.value,
    days: (end.timeMs - start.timeMs) / DAY_MS,
    netFlows,
    netPerformance: end.value - start.value - netFlows,
    timeWeightedReturn: index - 1,
    moneyWeightedReturn: moneyWeightedReturn(rows),
    maxDrawdown,
    history,
  };
}

type Performance = ReturnType<typeof summarizePortfolioPerformance>;
export const MIN_DAILY_TAIL_RISK_RETURNS = 100;
const LOSS_TAIL_PERCENT = 5;

/** Historical loss distribution from adjacent UTC dates, after external flows. */
export function historicalPortfolioTailRisk(portfolio: Performance) {
  let previousTime = portfolioDate(portfolio.openDate);
  let firstDate: string | null = null;
  let lastDate: string | null = null;
  const losses: number[] = [];
  for (const row of portfolio.history) {
    if (row.timeMs - previousTime === DAY_MS) {
      firstDate ??= new Date(previousTime).toISOString().slice(0, 10);
      lastDate = row.date;
      losses.push(row.periodReturn === 0 ? 0 : -row.periodReturn);
    }
    previousTime = row.timeMs;
  }
  if (losses.length < MIN_DAILY_TAIL_RISK_RETURNS || firstDate === null || lastDate === null)
    return { status: "insufficient" as const, observations: losses.length };

  losses.sort((a, b) => b - a);
  const tailCount = losses.length * LOSS_TAIL_PERCENT / 100;
  const fullObservations = Math.floor(tailCount);
  const fractionalObservation = tailCount - fullObservations;
  const worst = losses.slice(0, fullObservations).reduce((sum, loss) => sum + loss, 0);
  const valueAtRisk = losses[fullObservations]!;
  const expectedShortfall = (worst + valueAtRisk * fractionalObservation) / tailCount;
  if (!Number.isFinite(valueAtRisk) || !Number.isFinite(expectedShortfall))
    return { status: "out-of-range" as const, observations: losses.length };

  return {
    status: "ready" as const,
    observations: losses.length,
    firstDate,
    lastDate,
    confidence: (100 - LOSS_TAIL_PERCENT) / 100,
    valueAtRisk,
    expectedShortfall,
  };
}

type MonthMark = { date: string; logIndex: number; benchmarkLevel: number };

/** Use the latest contiguous run of completed months with common observations near month-end. */
function benchmarkRisk(portfolio: Performance, levels: ReadonlyMap<number, number>) {
  const closingTime = portfolioDate(portfolio.closeDate);
  const marks = new Map<number, MonthMark>();
  function trackMonth(timeMs: number, date: string, logIndex: number) {
    const benchmarkLevel = levels.get(timeMs);
    if (benchmarkLevel === undefined) return;
    const observation = new Date(timeMs);
    const year = observation.getUTCFullYear();
    const month = observation.getUTCMonth();
    const end = new Date(timeMs);
    end.setUTCMonth(month + 1, 0);
    if (end.valueOf() > closingTime || end.valueOf() - timeMs > 7 * DAY_MS) return;
    marks.set(year * 12 + month, { date, logIndex, benchmarkLevel });
  }

  trackMonth(portfolioDate(portfolio.openDate), portfolio.openDate, 0);
  let runningLog = 0;
  let previousValue = portfolio.openingValue;
  for (const { date, timeMs, value, externalFlow } of portfolio.history) {
    // Use the original factor rather than a rounded return near -100%.
    runningLog += Math.log((value - externalFlow) / previousValue);
    trackMonth(timeMs, date, runningLog);
    previousValue = value;
  }
  const lastMonth = [...marks.keys()].at(-1) ?? 0;
  const sample: MonthMark[] = [];
  for (let month = lastMonth; marks.has(month); month--) sample.push(marks.get(month)!);
  sample.reverse();
  const months = Math.max(0, sample.length - 1);
  if (months < MIN_MONTHLY_RISK_RETURNS) return { status: "insufficient" as const, months };
  const activeReturns = sample.slice(1).map((mark, i) => {
    const previous = sample[i]!;
    return Math.expm1(mark.logIndex - previous.logIndex) - (mark.benchmarkLevel / previous.benchmarkLevel - 1);
  });
  const mean = activeReturns.reduce((total, value) => total + value, 0) / months;
  const variance = activeReturns.reduce((total, value) => total + (value - mean) ** 2, 0) / (months - 1);
  const annualizedError = Math.sqrt(12 * variance);
  if (!Number.isFinite(annualizedError)) return { status: "out-of-range" as const, months };
  const trackingError = annualizedError <= 1e-12 ? 0 : annualizedError;
  return {
    status: "ready" as const, months, start: sample[0]!.date, end: sample.at(-1)!.date,
    trackingError, informationRatio: trackingError === 0 ? null : (12 * mean) / trackingError,
  };
}

/** Compare with user-supplied total-return index levels in the portfolio reporting currency. */
export function comparePortfolioBenchmark(
  portfolio: Performance,
  input: string,
  currency: string,
) {
  if (input.length > MAX_PORTFOLIO_PERFORMANCE_INPUT) throw Error("INPUT_TOO_LARGE");
  const lines = input.replace(/^\ufeff/, "").trim().split(/\r?\n/);
  if (lines[0]?.trim().toLowerCase() !== PORTFOLIO_BENCHMARK_HEADER) throw Error("INVALID_HEADER");
  if (lines.length < 3 || lines.length > MAX_ROWS + 1) throw Error("INVALID_OBSERVATION_COUNT");
  const levels = new Map<number, number>();
  let previousTime = Number.NEGATIVE_INFINITY;
  for (const line of lines.slice(1)) {
    const fields = line.split(",").map(field => field.trim());
    const [date, rawLevel, code] = fields;
    if (fields.length !== 3 || !date) throw Error("INVALID_DATE");
    const timeMs = portfolioDate(date);
    if (timeMs <= previousTime) throw Error("DATES_MUST_INCREASE");
    if (code !== currency) throw Error("BENCHMARK_CURRENCY_MISMATCH");
    const level = amount(rawLevel);
    if (level <= 0) throw Error("INVALID_BENCHMARK_LEVEL");
    levels.set(timeMs, level);
    previousTime = timeMs;
  }

  const openTime = portfolioDate(portfolio.openDate);
  const endTime = portfolio.history.at(-1)!.timeMs;
  const openingLevel = levels.get(openTime);
  const closingLevel = levels.get(endTime);
  if (openingLevel === undefined || closingLevel === undefined) throw Error("MISSING_BENCHMARK_ENDPOINTS");
  const benchmarkReturn = closingLevel / openingLevel - 1;
  const points = [{ timeMs: openTime, cumulativeReturn: 0 }];
  for (const observation of portfolio.history) {
    const level = levels.get(observation.timeMs);
    if (level !== undefined) points.push({
      timeMs: observation.timeMs, cumulativeReturn: level / openingLevel - 1,
    });
  }
  return {
    benchmarkReturn,
    excessReturn: portfolio.timeWeightedReturn - benchmarkReturn,
    matchedDates: points.length,
    valuationDates: portfolio.history.length + 1,
    points,
    risk: benchmarkRisk(portfolio, levels),
  };
}
