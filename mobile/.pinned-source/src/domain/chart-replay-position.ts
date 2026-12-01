import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence";

export type ReplayPosition = {
  after: number; side: "LONG" | "SHORT"; stop: number; target: number;
  quoteNotional: number; feeBps: number;
};
export type ReplayPositionResult =
  | { state: "WAITING" | "INVALID_OPEN" | "GAP" }
  | { state: "OPEN"; entry: number; enteredAt: number; asOf: number; markedPnl: number }
  | { state: "CLOSED"; entry: number; enteredAt: number; exit: number; closedAt: number;
      outcome: "STOP" | "TARGET"; pnl: number; fees: number };

/** Simulated fills consume only the candle prefix already visible to the user. */
export function replayPositionResult(rows: readonly Candle[], interval: AutoChartInterval, draft: ReplayPosition): ReplayPositionResult {
  const anchor = rows.findIndex(bar => bar.closeTime === draft.after);
  if (anchor < 0 || anchor + 1 === rows.length) return { state: "WAITING" };
  const step = AUTO_CHART_INTERVALS[interval];
  const signal = rows[anchor]!;
  const entryBar = rows[anchor + 1]!;
  if (entryBar.openTime - signal.openTime !== step) return { state: "GAP" };
  const entry = entryBar.open;
  const direction = draft.side === "LONG" ? 1 : -1;
  if (!Number.isFinite(entry) || entry <= 0 || (entry - draft.stop) * direction <= 0 ||
      (draft.target - entry) * direction <= 0) return { state: "INVALID_OPEN" };
  const quantity = draft.quoteNotional / entry;
  const costs = (exit: number) => quantity * (entry + exit) * draft.feeBps / 10000;
  const pnl = (exit: number) => direction * (exit - entry) * quantity - costs(exit);
  for (let index = anchor + 1; index < rows.length; index++) {
    const bar = rows[index]!;
    if (bar.openTime - rows[index - 1]!.openTime !== step) return { state: "GAP" };
    const long = draft.side === "LONG";
    const openStop = long ? bar.open <= draft.stop : bar.open >= draft.stop;
    const openTarget = long ? bar.open >= draft.target : bar.open <= draft.target;
    const stop = long ? bar.low <= draft.stop : bar.high >= draft.stop;
    const target = long ? bar.high >= draft.target : bar.low <= draft.target;
    if (!stop && !target) continue;
    // Opening gaps have known order. Inside a bar hitting both, use stop first.
    const outcome = openStop || (!openTarget && stop) ? "STOP" : "TARGET";
    const exit = outcome === "STOP" ? (openStop ? bar.open : draft.stop) : draft.target;
    return { state: "CLOSED", outcome, entry, enteredAt: entryBar.openTime, exit,
      closedAt: bar.closeTime, fees: costs(exit), pnl: pnl(exit) };
  }
  return { state: "OPEN", entry, enteredAt: entryBar.openTime, asOf: rows.at(-1)!.closeTime,
    markedPnl: pnl(rows.at(-1)!.close) };
}
