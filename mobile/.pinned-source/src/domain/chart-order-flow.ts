import type { VetoLiveBook, VetoLiveTrade } from "./veto-live-market.ts";

export const CHART_DEPTH_SPACING_MS = 5_000;
export const CHART_FLOW_WINDOW_MS = 5 * 60_000;
export const CHART_MAX_PRINTS = 2_000;
export const CHART_MAX_BOOKS = 60;

export type FlowRow = { price: number; buy: number; sell: number; count: number };
export type FlowBar = { start: number; rows: FlowRow[]; delta: number; count: number };

function addPrint(rows: Map<number, FlowRow>, print: VetoLiveTrade) {
  const row = rows.get(print.price) ?? { price: print.price, buy: 0, sell: 0, count: 0 };
  row[print.side === "B" ? "buy" : "sell"] += print.size;
  row.count++;
  rows.set(print.price, row);
}

/** Use exact printed prices; sizing is denominated in base units, not candle volume. */
export function deriveChartTradeFlow(prints: readonly VetoLiveTrade[], symbol: string, now: number, intervalMs: number) {
  const seen = new Set<string>();
  const profile = new Map<number, FlowRow>();
  const bars = new Map<number, VetoLiveTrade[]>();
  let first: number | null = null;
  let last: number | null = null;
  for (const print of prints) {
    if (print.symbol !== symbol || !print.id || seen.has(print.id) ||
        (print.side !== "B" && print.side !== "A") ||
        !Number.isSafeInteger(print.time) || print.time < now - CHART_FLOW_WINDOW_MS || print.time > now ||
        !Number.isFinite(print.price) || print.price <= 0 || !Number.isFinite(print.size) || print.size <= 0) continue;
    seen.add(print.id);
    first = first === null ? print.time : Math.min(first, print.time);
    last = last === null ? print.time : Math.max(last, print.time);
    addPrint(profile, print);
    if (intervalMs !== 60_000 && intervalMs !== 300_000) continue;
    const start = Math.floor(print.time / intervalMs) * intervalMs;
    const bar = bars.get(start) ?? [];
    bar.push(print);
    bars.set(start, bar);
  }
  const footprint = [...bars.entries()].sort(([a], [b]) => b - a).slice(0, 3).map(([start, bar]): FlowBar => {
    const rows = new Map<number, FlowRow>();
    let delta = 0;
    for (const print of bar) {
      addPrint(rows, print);
      delta += print.side === "B" ? print.size : -print.size;
    }
    return { start, rows: [...rows.values()].sort((a, b) => b.price - a.price), delta, count: bar.length };
  });
  return { first, last, count: seen.size, footprint, profile: [...profile.values()].sort((a, b) => b.price - a.price) };
}

/** L2 snapshots are independent observations. A gap must remain blank. */
export function chartDepthHistory(history: readonly VetoLiveBook[], symbol: string, now: number) {
  const books = history.filter(book => book.symbol === symbol &&
    Number.isSafeInteger(book.observedAt) && book.observedAt <= now && book.observedAt > now - CHART_FLOW_WINDOW_MS);
  const columns = new Map<number, VetoLiveBook>();
  for (const book of books) {
    const at = Math.floor(book.observedAt / CHART_DEPTH_SPACING_MS);
    if ((columns.get(at)?.observedAt ?? 0) < book.observedAt) columns.set(at, book);
  }
  return [...columns.values()].sort((a, b) => a.observedAt - b.observedAt);
}

/** Build the value area around the largest observed price row. Empty prices
 * between prints never receive imputed volume or a fabricated tick size. */
export function chartTradeValueArea(profile: readonly FlowRow[]) {
  const rows = profile.map(row => ({ price: row.price, volume: row.buy + row.sell }))
    .filter(row => Number.isFinite(row.price) && row.price > 0 && Number.isFinite(row.volume) && row.volume > 0)
    .sort((a, b) => a.price - b.price);
  if (!rows.length) return null;
  const total = rows.reduce((sum, row) => sum + row.volume, 0);
  if (!Number.isFinite(total)) return null;
  const poc = rows.reduce((best, row, index) => row.volume > rows[best]!.volume ? index : best, 0);
  let low = poc, high = poc, coverage = rows[poc]!.volume;
  while (coverage < total * .7 && (low > 0 || high + 1 < rows.length)) {
    if ((rows[low - 1]?.volume ?? -1) >= (rows[high + 1]?.volume ?? -1)) {
      coverage += rows[--low]!.volume;
    } else {
      coverage += rows[++high]!.volume;
    }
  }
  return { poc: rows[poc]!.price, low: rows[low]!.price, high: rows[high]!.price, coverage: coverage / total };
}

export function chartBookDepthReadout(book: VetoLiveBook, levels = 10) {
  const bids = book.bids.slice(0, levels), asks = book.asks.slice(0, levels);
  const bid = bids[0]?.price, ask = asks[0]?.price;
  if (bid == null || ask == null || !(ask > bid && bid > 0)) return null;
  const bidQuote = bids.reduce((sum, row) => sum + row.quoteNotional, 0);
  const askQuote = asks.reduce((sum, row) => sum + row.quoteNotional, 0);
  const total = bidQuote + askQuote;
  if (!Number.isFinite(total) || total <= 0) return null;
  return {
    bidLevels: bids.length, askLevels: asks.length,
    spread: ask - bid, spreadBps: 10_000 * (ask - bid) / ((bid + ask) / 2),
    imbalance: (bidQuote - askQuote) / total,
  };
}
