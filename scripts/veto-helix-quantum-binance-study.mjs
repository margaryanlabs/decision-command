import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { closedBars, observations, studyRules } from "./veto-helix-quantum-study.mjs";

const FOUR_HOURS = 4 * 60 * 60 * 1_000;
const FUNDING_INTERVAL = 2 * FOUR_HOURS;
const MAX_CLOCK_OFFSET_MS = 30_000;
const WINDOW_BOUNDARIES = [
  "2025-01-01T00:00:00Z", "2025-07-01T00:00:00Z", "2025-10-01T00:00:00Z", "2026-01-01T00:00:00Z",
].map(Date.parse);
const ROUND_TRIP_BPS = [20, 50];

export function normalizeFunding(rows, symbol, start, end) {
  if (!Array.isArray(rows) || rows.length !== (end - start) / FUNDING_INTERVAL) {
    throw new Error("Missing funding slots");
  }
  return rows.map((row, index) => {
    const time = start + index * FUNDING_INTERVAL;
    const rate = Number(row?.fundingRate);
    const mark = Number(row?.markPrice);
    if (row?.symbol !== symbol || !Number.isSafeInteger(row?.fundingTime) ||
      Math.abs(row.fundingTime - time) > MAX_CLOCK_OFFSET_MS ||
      typeof row.fundingRate !== "string" || row.fundingRate.trim() === "" ||
      typeof row.markPrice !== "string" || !Number.isFinite(rate) || Math.abs(rate) > 0.05 ||
      !Number.isFinite(mark) || mark <= 0) throw new Error("Invalid funding slot");
    return { time, rate, mark };
  });
}

export function longFundingDebitBps(trade, funding) {
  // A next-open proxy trades after settlement when an entry shares its timestamp.
  return funding.filter(({ time }) => time > trade.entry && time <= trade.exit)
    .reduce((total, event) => total + event.rate * event.mark / trade.entryPrice * 10_000, 0);
}

const round = (value) => Number(value.toFixed(2));

function metrics(trades, funding) {
  const debits = trades.map((trade) => longFundingDebitBps(trade, funding));
  const mean = (samples) => samples.length
    ? round(samples.reduce((sum, sample) => sum + sample, 0) / samples.length)
    : null;
  return {
    observations: trades.length,
    grossMeanBps: mean(trades.map((trade) => trade.grossBps)),
    fundingDebitMeanBps: mean(debits),
    costScenarios: ROUND_TRIP_BPS.map((costBps) => {
      const net = trades.map((trade, index) => trade.grossBps - debits[index] - costBps);
      return {
        roundTripBps: costBps,
        netMeanBps: mean(net),
        positiveObservations: net.filter((value) => value > 0).length,
      };
    }),
  };
}

export function runBinanceStudy(symbol, { klines, funding }) {
  if (!["BTCUSDT", "ETHUSDT"].includes(symbol)) throw new Error("Unexpected research instrument");
  const start = WINDOW_BOUNDARIES[0];
  const end = WINDOW_BOUNDARIES.at(-1);
  const bars = closedBars(klines.map(([t, o, h, l, c, v, T]) => ({ t, o, h, l, c, v, T, s: symbol, i: "4h" })), end, symbol);
  if (bars.length !== klines.length || bars.length !== (end - start) / FOUR_HOURS ||
    bars[0].time !== start || bars.at(-1).time !== end - FOUR_HOURS) throw new Error("Missing candles for the research period");
  const settlements = normalizeFunding(funding, symbol, start, end);
  return {
    symbol,
    klines: bars.length,
    fundingEvents: settlements.length,
    windows: ["research", "validation", "finalDiagnostic"].map((name, index) => {
      const startIndex = (WINDOW_BOUNDARIES[index] - start) / FOUR_HOURS;
      const endIndex = (WINDOW_BOUNDARIES[index + 1] - start) / FOUR_HOURS;
      return {
        name,
        startUtc: new Date(WINDOW_BOUNDARIES[index]).toISOString(),
        endExclusiveUtc: new Date(WINDOW_BOUNDARIES[index + 1]).toISOString(),
        rules: Object.fromEntries(Object.entries(studyRules).map(([id, signal]) =>
          [id, metrics(observations(bars, startIndex, endIndex, signal), settlements)])),
      };
    }),
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (!process.argv[2]) throw new Error("Usage: node scripts/veto-helix-quantum-binance-study.mjs <input.json>");
  const raw = JSON.parse(readFileSync(process.argv[2]));
  const instruments = ["BTCUSDT", "ETHUSDT"].map((symbol) => {
    const data = raw[symbol];
    const hash = (rows) => createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const hashes = {
      klines: hash(data.klines.map((row) => row.slice(0, 7))),
      funding: hash(data.funding.map(({ symbol, fundingTime, fundingRate, markPrice }) =>
        [symbol, fundingTime, fundingRate, markPrice])),
    };
    return { ...runBinanceStudy(symbol, data), hashes };
  });
  console.log(JSON.stringify({
    hypothesisId: "HELIX-Q-002",
    venue: "Binance USD-M perpetual",
    classification: "EXPERIMENTAL_OHLC_AND_PUBLISHED_FUNDING",
    instruments,
  }, null, 2));
}
