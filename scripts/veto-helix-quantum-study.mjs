import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FOUR_HOURS = 4 * 60 * 60 * 1000;
const LOOKBACK = 20;
const HOLD_BARS = 3;
const COST_STRESSES_BPS = [20, 50];

export const studyRules = Object.freeze({
  alwaysLong: () => true,
  closeBreakout: (close, prior) => close > Math.max(...prior),
  trendContinuation: (close, prior, mean) =>
    close > prior.at(-1) && prior.at(-1) > prior.at(-2) && close > mean && prior.at(-1) > mean,
  reversion: (close, prior, mean) => {
    const variance = prior.reduce((sum, value) => sum + (value - mean) ** 2, 0) / prior.length;
    return prior.at(-1) < mean - 1.5 * Math.sqrt(variance) && close > prior.at(-1) && close < mean;
  },
});

export function closedBars(raw, cutoff, symbol = "BTC") {
  if (!Array.isArray(raw) || !Number.isSafeInteger(cutoff)) throw new Error("Invalid capture");
  const bars = raw.filter((bar, index) => {
    if (!bar || bar.s !== symbol || bar.i !== "4h" || !Number.isSafeInteger(bar.t) ||
      bar.t % FOUR_HOURS !== 0 || bar.T !== bar.t + FOUR_HOURS - 1 ||
      (index && bar.t !== raw[index - 1].t + FOUR_HOURS)) throw new Error("Invalid 4h chronology");
    return bar.T < cutoff;
  }).map((bar) => {
    const [open, high, low, close, volume] = [bar.o, bar.h, bar.l, bar.c, bar.v].map(Number);
    if (![open, high, low, close].every((value) => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(volume) || volume < 0 || high < Math.max(open, close) || low > Math.min(open, close)) {
      throw new Error("Invalid OHLCV");
    }
    return { time: bar.t, open, close };
  });
  if (bars.length < 3 * (LOOKBACK + HOLD_BARS + 1)) throw new Error("Insufficient closed candles");
  return bars;
}

export function observations(bars, start, end, signal) {
  const trades = [];
  for (let index = start + LOOKBACK; index + HOLD_BARS < end; index++) {
    const prior = bars.slice(index - LOOKBACK, index).map((bar) => bar.close);
    const mean = prior.reduce((sum, value) => sum + value, 0) / LOOKBACK;
    if (!signal(bars[index].close, prior, mean)) continue;

    const entry = bars[index + 1];
    const exit = bars[index + HOLD_BARS];
    trades.push({ signal: bars[index].time + FOUR_HOURS - 1, entry: entry.time, exit: exit.time + FOUR_HOURS - 1, entryPrice: entry.open,
      grossBps: (exit.close / entry.open - 1) * 10_000 });
    index += HOLD_BARS;
  }
  return trades;
}

function summarize(trades) {
  const mean = (values) => values.length
    ? Number((values.reduce((total, value) => total + value, 0) / values.length).toFixed(2))
    : null;
  return {
    observations: trades.length,
    grossMeanBps: mean(trades.map((trade) => trade.grossBps)),
    afterAssumedCosts: COST_STRESSES_BPS.map((roundTripBps) => ({
      roundTripBps,
      meanBps: mean(trades.map((trade) => trade.grossBps - roundTripBps)),
    })),
  };
}

export function runStudy(raw, cutoff) {
  const bars = closedBars(raw, cutoff);
  const splits = [0, Math.floor(bars.length * 0.5), Math.floor(bars.length * 0.75), bars.length];
  const windows = ["research", "validation", "finalDiagnostic"].map((name, index) => {
    const start = splits[index];
    const end = splits[index + 1];
    return {
      name,
      startUtc: new Date(bars[start].time).toISOString(),
      endExclusiveUtc: new Date(bars[end - 1].time + FOUR_HOURS).toISOString(),
      rules: Object.fromEntries(Object.entries(studyRules).map(([id, signal]) =>
        [id, summarize(observations(bars, start, end, signal))])),
    };
  });
  return {
    hypothesisId: "HELIX-Q-001",
    strategyVersion: "close-proxy-v1",
    classification: "EXPERIMENTAL_OHLC_DIAGNOSTIC",
    market: "Hyperliquid BTC perpetual / 4h",
    closedCandles: bars.length,
    costs: "Assumed round-trip spread, fees and slippage; funding excluded",
    windows,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const src = readFileSync(new URL("../tests/fixtures/charts-hyperliquid-btc-4h.json", import.meta.url));
  const request = JSON.parse(readFileSync(new URL("../tests/fixtures/charts-hyperliquid-request.json", import.meta.url)));
  const result = runStudy(JSON.parse(src), request.req.endTime);
  console.log(JSON.stringify({ ...result, datasetSha256: createHash("sha256").update(src).digest("hex") }, null, 2));
}
