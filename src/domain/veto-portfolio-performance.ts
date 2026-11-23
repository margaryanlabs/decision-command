/** Daily portfolio valuations in one reporting currency, observed after external flows. */
export type PortfolioValuation = {
  date: string;
  timeMs: number;
  value: number;
  externalFlow: number;
};

const DAY_MS = 86_400_000;
const MAX_ROWS = 3_661;
const MAX_INPUT_LENGTH = 220_000;
const AMOUNT = /^[+-]?(?:\d+)(?:\.\d{1,12})?$/;
const DECIMAL_LIMIT = 1e15;
const amount = (raw: string | undefined) => {
  if (raw === undefined || !AMOUNT.test(raw)) throw Error("INVALID_AMOUNT");
  const value = Number(raw);
  if (!Number.isFinite(value) || Math.abs(value) > DECIMAL_LIMIT) throw Error("INVALID_AMOUNT");
  return value;
};

export function parsePortfolioValuations(input: string): PortfolioValuation[] {
  if (input.length > MAX_INPUT_LENGTH) throw Error("INPUT_TOO_LARGE");
  const lines = input.replace(/^\ufeff/, "").trim().split(/\r?\n/);
  if (lines[0]?.trim().toLowerCase() !== "date,value,external_flow") throw Error("INVALID_HEADER");
  if (lines.length < 3 || lines.length > MAX_ROWS + 1) throw Error("INVALID_OBSERVATION_COUNT");
  const rows: PortfolioValuation[] = [];
  for (const line of lines.slice(1)) {
    const fields = line.split(",").map(field => field.trim());
    const [date, rawValue, rawFlow] = fields;
    if (fields.length !== 3 || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Error("INVALID_DATE");
    const timeMs = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(timeMs) || new Date(timeMs).toISOString().slice(0, 10) !== date) throw Error("INVALID_DATE");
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
    const periodReturn = (row.value - row.externalFlow) / previous.value - 1;
    index *= 1 + periodReturn;
    if (!Number.isFinite(index)) throw Error("RETURN_RANGE_EXCEEDED");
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
