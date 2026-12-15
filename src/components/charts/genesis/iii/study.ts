import { archive, initial } from "./archive.ts";
export const studyRows = archive.slice(0, initial + 1);
export const variants = [
  { label: "v1", lookback: 3 },
  { label: "v2", lookback: 6 },
] as const;
export const size = 0.1;
export const feeBps = 5;
// Educational, non-overlapping long/cash decisions. Forecast nothing.
// Entry and exit use subsequent opens. The last decision needs two future opens.
// Fees on both legs, fixed fraction of current balance. No trading interfaces.
export function replay(lookback: number, benchmark = false) {
  let balance = 10000,
    peak = balance,
    drawdown = 0,
    fees = 0;
  const log = [];
  for (let i = 6; i + 2 < studyRows.length; i++) {
    const signal = studyRows[i]!;
    if (!benchmark && signal.close <= studyRows[i - lookback]!.close) continue;
    const entry = studyRows[i + 1]!.open,
      exit = studyRows[i + 2]!.open;
    const units = (balance * size) / entry;
    const fee = (feeBps / 10000) * (entry + exit) * units;
    fees += fee;
    const pnl = (exit - entry) * units - fee;
    balance += pnl;
    peak = Math.max(peak, balance);
    drawdown = Math.max(drawdown, (1 - balance / peak) * 100);
    log.push({ at: signal.closeTime, entry, exit, fee, pnl, balance });
  }
  return { log, fees, drawdown, net: balance - 10000 };
}
