import type { Candle, OrderBookSnapshot } from "../data/market/market-intelligence";
import { analyzeAutoChart, AUTO_CHART_INTERVALS, closedAutoChartCandles } from "./auto-chart-analysis.ts";

export const RESEARCH_SYMBOLS = ["BTC", "ETH", "SOL"] as const;
export type ResearchSymbol = typeof RESEARCH_SYMBOLS[number];
export const RESEARCH_STEP = AUTO_CHART_INTERVALS["5m"];
export const RESEARCH_COST_BPS = 10;
export type ResearchDecision = "PAPER_LONG" | "WAIT" | "VETO";
export type ResearchReason = "UP_TREND" | "RANGE" | "DOWN_TREND" | "WIDE_SPREAD";
export type ResearchObservation = {
  symbol: ResearchSymbol;
  close_ms: number;
  entry_ms: number;
  book_ms: number;
  spread_bps: number;
  decision: ResearchDecision;
  reason: ResearchReason;
  regime: "UP" | "DOWN" | "RANGE";
  close_price: number;
};

export type ResearchResult = ResearchObservation & {
  captured_at: string;
  entry_price: number | null;
  exit_price: number | null;
  baseline_bps: number | null;
  filtered_bps: number | null;
};

export const latestResearchClose = (now: number) =>
  Math.floor((now - 2_000) / RESEARCH_STEP) * RESEARCH_STEP - 1;

export function observeResearchMarket(
  symbol: ResearchSymbol, rows: Candle[], book: OrderBookSnapshot, now: number,
): ResearchObservation | null {
  const observed = analyzeAutoChart(closedAutoChartCandles(rows, "5m", now), "5m", now);
  if (observed.status !== "READY" || !observed.direction ||
      observed.lastCloseTime !== latestResearchClose(now) ||
      observed.latestPrice == null || !Number.isFinite(observed.latestPrice) || observed.latestPrice <= 0 ||
      book.symbol !== symbol || !Number.isSafeInteger(book.time) || now - book.time > 15_000 || book.time > now + 1_000)
    return null;
  const bid = book.bids[0], ask = book.asks[0];
  if (!bid || !ask || ![bid.price, bid.size, ask.price, ask.size].every(n => Number.isFinite(n) && n > 0) ||
      bid.price >= ask.price) return null;
  const spread = 10_000 * (ask.price - bid.price) / ((ask.price + bid.price) / 2);
  if (!Number.isFinite(spread) || spread > 10_000) return null;
  const spreadBps = Math.round(spread * 10_000) / 10_000;
  const veto = spreadBps > 12;
  const regime = observed.direction;
  return {
    symbol, close_ms: observed.lastCloseTime,
    // The first possible entry is still in the future at decision time.
    entry_ms: observed.lastCloseTime + RESEARCH_STEP + 1,
    book_ms: book.time, spread_bps: spreadBps, regime,
    decision: veto ? "VETO" : regime === "UP" ? "PAPER_LONG" : "WAIT",
    reason: veto ? "WIDE_SPREAD" : regime === "UP" ? "UP_TREND" : regime === "DOWN" ? "DOWN_TREND" : "RANGE",
    close_price: observed.latestPrice,
  };
}

export function settleResearchMarket(
  record: ResearchResult, rows: readonly Candle[], now: number,
) {
  if (record.entry_ms + RESEARCH_STEP - 1 > latestResearchClose(now) ||
      Date.parse(record.captured_at) >= record.entry_ms) return null;
  const bar = rows.find(row => row.openTime === record.entry_ms &&
    row.closeTime === record.entry_ms + RESEARCH_STEP - 1);
  if (!bar || ![bar.open, bar.close].every(n => Number.isFinite(n) && n > 0)) return null;
  return { entry_price: bar.open, exit_price: bar.close };
}
