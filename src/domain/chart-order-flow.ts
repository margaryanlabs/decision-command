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
