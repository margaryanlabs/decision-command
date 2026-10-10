/**
 * Alpha Factory V1 — deterministic, client-side RESEARCH sandbox.
 * No network calls, broker credentials, trade execution or capital permissions.
 * Fixed specifications prevent retrospective parameter optimization in this UI.
 */
export type DatasetKind = "USER_CSV" | "DEMO_SYNTHETIC" | "KRAKEN_PUBLIC_SPOT_XBTUSD_1H";
export type Family = "TREND" | "BREAKOUT" | "MEAN_REVERSION";
export type ResearchState = "RESEARCH_ONLY" | "INSUFFICIENT_SAMPLE";

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
}
export interface StrategySpec {
  id: string;
  family: Family;
  fast?: number;
  slow?: number;
  window?: number;
  threshold?: number;
}
export interface StrategyResult {
  spec: StrategySpec;
  state: ResearchState;
  validationReturnPct: number;
  maxDrawdownPct: number;
  benchmarkReturnPct: number;
  excessReturnPct: number;
  turnover: number;
  entries: number;
  equity: number[];
  barReturns: number[];
  meanAbsolutePeerCorrelation: number | null;
}
export interface ArenaReport {
  engine: "alpha-factory-offline-v1";
  source: DatasetKind;
  datasetRows: number;
  firstTimestamp: string;
  lastTimestamp: string;
  developmentBars: number;
  validationBars: number;
  sealedHoldoutBars: number;
  allInTurnoverCostBps: number;
  riskStatement: string;
  strategies: StrategyResult[];
}

/** Prespecified, not discovered or optimized. Identical data means identical results. */
export const FIXED_CANDIDATES: readonly StrategySpec[] = [
  { id: "TREND-08-21", family: "TREND", fast: 8, slow: 21 },
  { id: "TREND-12-36", family: "TREND", fast: 12, slow: 36 },
  { id: "TREND-18-55", family: "TREND", fast: 18, slow: 55 },
  { id: "BREAKOUT-12", family: "BREAKOUT", window: 12 },
  { id: "BREAKOUT-24", family: "BREAKOUT", window: 24 },
  { id: "BREAKOUT-48", family: "BREAKOUT", window: 48 },
  { id: "REVERT-16", family: "MEAN_REVERSION", window: 16, threshold: 1.5 },
  { id: "REVERT-24", family: "MEAN_REVERSION", window: 24, threshold: 1.75 },
  { id: "REVERT-40", family: "MEAN_REVERSION", window: 40, threshold: 2.0 },
];

function validPositive(x: number): boolean {
  return Number.isFinite(x) && x > 0;
}

/** Plain unquoted CSV only: timestamp,open,high,low,close[,volume]. */
export function parseCandleCsv(csv: string): Candle[] {
  if (csv.length > 3_000_000) throw new Error("CSV превышает 3 МБ.");
  const lines = csv.replace(/^\uFEFF/, "").replace(/\r/g, "").trim().split("\n");
  if (lines.length < 301) throw new Error("Нужно минимум 300 свечей с заголовком CSV.");
  if (lines.length > 10001) throw new Error("Максимум 10 000 свечей для браузерного эксперимента.");
  const headers = lines[0]!.split(",").map((s) => s.trim().toLowerCase());
  const fields = ["timestamp", "open", "high", "low", "close"];
  const ix = fields.map((name) => headers.indexOf(name));
  if (ix.some((index) => index < 0)) {
    throw new Error("Заголовки: timestamp,open,high,low,close[,volume].");
  }
  const rows: Candle[] = [];
  let last = -Infinity;
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i]!.split(",").map((p) => p.trim());
    if (parts.length !== headers.length) throw new Error("Неверное число колонок, строка " + (i + 1));
    const rawTime = parts[ix[0]!]!;
    const numericTime = Number(rawTime);
    const time = /^\d{10,13}$/.test(rawTime)
      ? numericTime < 100000000000 ? numericTime * 1000 : numericTime
      : Date.parse(rawTime);
    const open = Number(parts[ix[1]!]!), high = Number(parts[ix[2]!]!);
    const low = Number(parts[ix[3]!]!), close = Number(parts[ix[4]!]!);
    if (!Number.isFinite(time) || time <= last) {
      throw new Error("Время должно возрастать без повторов, строка " + (i + 1));
    }
    if (![open, high, low, close].every(validPositive) ||
        high < Math.max(open, low, close) || low > Math.min(open, close)) {
      throw new Error("Некорректные OHLC цены, строка " + (i + 1));
    }
    last = time;
    rows.push({ time, open, high, low, close });
  }
  if (rows.length < 300) throw new Error("Нужно не меньше 300 валидных свечей.");
  return rows;
}

/** Explicitly synthetic demonstration — never market data. Deterministic seed. */
export function syntheticCandles(): Candle[] {
  let state = 0x5f3759df;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  let price = 50000;
  const rows: Candle[] = [];
  const start = Date.UTC(2025, 0, 1);
  for (let i = 0; i < 840; i++) {
    const drift = i < 260 ? 0.00055 : i < 540 ? -0.00035 : 0.00012;
    const shock = (random() + random() + random() - 1.5) * 0.022;
    const open = price;
    price = open * Math.exp(drift + shock);
    const amplitude = 0.002 + random() * 0.012;
    rows.push({
      time: start + i * 3600000,
      open,
      close: price,
      high: Math.max(open, price) * (1 + amplitude),
      low: Math.min(open, price) * (1 - amplitude),
    });
  }
  return rows;
}

function ema(values: readonly number[], period: number): number[] {
  const result: number[] = [];
  const alpha = 2 / (period + 1);
  for (let i = 0; i < values.length; i++) {
    result.push(i === 0 ? values[i]! : alpha * values[i]! + (1 - alpha) * result[i - 1]!);
  }
  return result;
}

/**
 * Position held from close[i-1] to close[i] uses evidence through close[i-2].
 * This explicit one-bar signal delay avoids trading on the price being predicted.
 */
function positions(spec: StrategySpec, bars: readonly Candle[]): number[] {
  const n = bars.length;
  const out = Array<number>(n).fill(0);
  const closes = bars.map((b) => b.close);
  const fastEma = spec.family === "TREND" ? ema(closes, spec.fast!) : [];
  const slowEma = spec.family === "TREND" ? ema(closes, spec.slow!) : [];
  const warmup = spec.family === "TREND" ? spec.slow! : spec.window!;
  for (let i = Math.max(2, warmup + 2); i < n; i++) {
    const j = i - 2;
    if (spec.family === "TREND") {
      out[i] = fastEma[j]! > slowEma[j]! ? 1 : -1;
    } else if (spec.family === "BREAKOUT") {
      const slice = bars.slice(j - spec.window!, j);
      const high = Math.max(...slice.map((b) => b.high));
      const low = Math.min(...slice.map((b) => b.low));
      out[i] = closes[j]! > high ? 1 : closes[j]! < low ? -1 : 0;
    } else {
      const sample = closes.slice(j - spec.window! + 1, j + 1);
      const mu = sample.reduce((s, x) => s + x, 0) / sample.length;
      const variance = sample.reduce((s, x) => s + (x - mu) ** 2, 0) / sample.length;
      const z = (closes[j]! - mu) / (Math.sqrt(variance) || Infinity);
      out[i] = z >= spec.threshold! ? -1 : z <= -spec.threshold! ? 1 : 0;
    }
  }
  return out;
}

function correlation(a: readonly number[], b: readonly number[]): number | null {
  if (a.length !== b.length || a.length < 3) return null;
  const ma = a.reduce((s, x) => s + x, 0) / a.length;
  const mb = b.reduce((s, x) => s + x, 0) / b.length;
  let cross = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! - ma, y = b[i]! - mb;
    cross += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa > 0 && bb > 0 ? Math.max(-1, Math.min(1, cross / Math.sqrt(aa * bb))) : null;
}

export function evaluateArena(
  bars: readonly Candle[],
  source: DatasetKind,
  allInTurnoverCostBps = 9,
): ArenaReport {
  if (bars.length < 300 || bars.length > 10000) throw new Error("Нужно 300–10 000 свечей.");
  if (!Number.isFinite(allInTurnoverCostBps) || allInTurnoverCostBps < 0 || allInTurnoverCostBps > 500) {
    throw new Error("Укажите допустимые затраты от 0 до 500 bps.");
  }
  // CSV parsing validates OHLC; reject invalid external arrays too.
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    if (!Number.isFinite(b.time) || ![b.open, b.high, b.low, b.close].every(validPositive) ||
        b.high < Math.max(b.open, b.close, b.low) || b.low > Math.min(b.open, b.close) ||
        (i > 0 && b.time <= bars[i - 1]!.time)) throw new Error("Недостоверная свеча №" + (i + 1));
  }
  const devEnd = Math.floor(bars.length * 0.6);
  const valEnd = Math.floor(bars.length * 0.8);
  const validationBars = valEnd - devEnd;
  const benchmark = (bars[valEnd - 1]!.close / bars[devEnd - 1]!.close - 1) * 100;
  const fee = allInTurnoverCostBps / 10000;
  const results: StrategyResult[] = [];
  for (const spec of FIXED_CANDIDATES) {
    const exposure = positions(spec, bars);
    let equity = 1, peak = 1, worst = 0, turnover = 0, entries = 0, previous = 0;
    const curve = [1], barReturns: number[] = [];
    // Sealed final 20% is NEVER accessed for signal selection, scoring or correlation.
    for (let i = devEnd; i < valEnd; i++) {
      const pos = exposure[i]!;
      const change = Math.abs(pos - previous);
      if (pos !== 0 && pos !== previous) entries++;
      turnover += change;
      const gross = pos * (bars[i]!.close / bars[i - 1]!.close - 1);
      const net = Math.max(-1, gross - fee * change);
      equity *= (1 + net);
      peak = Math.max(peak, equity);
      worst = Math.max(worst, peak > 0 ? 1 - equity / peak : 1);
      curve.push(equity);
      barReturns.push(net);
      previous = pos;
    }
    // Pay final exit cost explicitly.
    if (previous !== 0) {
      turnover += Math.abs(previous);
      equity = Math.max(0, equity * (1 - fee * Math.abs(previous)));
      curve[curve.length - 1] = equity;
      const last = barReturns.length - 1;
      barReturns[last] = (1 + barReturns[last]!) * (1 - fee * Math.abs(previous)) - 1;
      worst = Math.max(worst, peak > 0 ? 1 - equity / peak : 1);
    }
    results.push({
      spec,
      state: validationBars < 100 ? "INSUFFICIENT_SAMPLE" : "RESEARCH_ONLY",
      validationReturnPct: (equity - 1) * 100,
      maxDrawdownPct: worst * 100,
      benchmarkReturnPct: benchmark,
      excessReturnPct: (equity - 1) * 100 - benchmark,
      turnover,
      entries,
      equity: curve,
      barReturns,
      meanAbsolutePeerCorrelation: null,
    });
  }
  for (const item of results) {
    const peerCorr = results
      .filter((other) => other.spec.id !== item.spec.id)
      .map((other) => correlation(item.barReturns, other.barReturns))
      .filter((x): x is number => x !== null);
    item.meanAbsolutePeerCorrelation = peerCorr.length
      ? peerCorr.reduce((s, x) => s + Math.abs(x), 0) / peerCorr.length : null;
  }
  return {
    engine: "alpha-factory-offline-v1",
    source,
    datasetRows: bars.length,
    firstTimestamp: new Date(bars[0]!.time).toISOString(),
    lastTimestamp: new Date(bars[bars.length - 1]!.time).toISOString(),
    developmentBars: devEnd,
    validationBars,
    sealedHoldoutBars: bars.length - valEnd,
    allInTurnoverCostBps,
    riskStatement: "OFFLINE RESEARCH ONLY. No statistical significance, borrow/funding, fill latency, order-book capacity or live execution proved. Selection on validation contaminates it as a future holdout.",
    strategies: results,
  };
}


/**
 * Isolated chronological subwindow score for research candidate screening.
 * The scoring engine reads ONLY candles with indices < endExclusive; later
 * validation or sealed candles cannot change development candidate selection.
 * Never interpret these hypothetical close-to-close scores as simulated fills.
 */
export function scoreResearchWindow(
  bars: readonly Candle[],
  spec: StrategySpec,
  startInclusive: number,
  endExclusive: number,
  allInTurnoverCostBps = 9,
) {
  if (!Number.isInteger(startInclusive) || !Number.isInteger(endExclusive) ||
      startInclusive < 56 || endExclusive > bars.length || endExclusive - startInclusive < 20 ||
      !Number.isFinite(allInTurnoverCostBps) || allInTurnoverCostBps < 0 || allInTurnoverCostBps > 500) {
    throw new Error("Invalid bounded research window or trading-friction model");
  }
  const data = bars.slice(0, endExclusive);
  const exposure = positions(spec, data);
  let equity = 1, peak = 1, maxDrawdown = 0, turnover = 0, entries = 0, lastPosition = 0;
  const fee = allInTurnoverCostBps / 10000;
  const barReturns: number[] = [];
  for (let i = startInclusive; i < endExclusive; i++) {
    const position = exposure[i]!;
    const change = Math.abs(position - lastPosition);
    turnover += change;
    if (position !== 0 && position !== lastPosition) entries++;
    const gross = position * (data[i]!.close / data[i - 1]!.close - 1);
    const net = Math.max(-1, gross - fee * change);
    equity *= 1 + net;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak > 0 ? 1 - equity / peak : 1);
    barReturns.push(net);
    lastPosition = position;
  }
  if (lastPosition) {
    turnover += Math.abs(lastPosition);
    equity = Math.max(0, equity * (1 - fee * Math.abs(lastPosition)));
    const finalIndex = barReturns.length - 1;
    barReturns[finalIndex] = (1 + barReturns[finalIndex]!) * (1 - fee * Math.abs(lastPosition)) - 1;
    maxDrawdown = Math.max(maxDrawdown, peak > 0 ? 1 - equity / peak : 1);
  }
  return {
    returnPct: (equity - 1) * 100,
    maxDrawdownPct: maxDrawdown * 100,
    entries,
    turnover,
    observations: endExclusive - startInclusive,
    // Forecasts on different bars can be dependent and overlapping.
    barReturns,
  };
}

/**
 * Intentionally use the previous fully closed candle's predecessors, not
 * the latest closed candle itself. Output is a non-trading stance for the next
 * hourly reference return; it assumes NO observable executable fill.
 */
export function nextReferenceExposure(bars: readonly Candle[], spec: StrategySpec): -1 | 0 | 1 {
  if (bars.length < 60) throw new Error("Insufficient past observations");
  const last = bars[bars.length - 1]!;
  const dummy: Candle = {
    time: last.time + 3_600_000, open: last.close, close: last.close,
    high: last.close, low: last.close,
  };
  return positions(spec, [...bars, dummy])[bars.length] as -1 | 0 | 1;
}
