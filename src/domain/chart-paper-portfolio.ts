import type { PaperDockRun } from "./veto-charts-v129-paper-dock.ts";

const MINUTE = 60_000;
type Mark = { slot: number; at: number; equity: number };

export function synchronizedPaperPortfolio(runs: readonly PaperDockRun[], asOf: number) {
  if (!runs.length || !Number.isFinite(asOf) || new Set(runs.map(run => run.id)).size !== runs.length) return null;
  const marks = runs.map(run => {
    const result = new Map<number, Mark>();
    for (const item of run.portfolio?.ticks ?? []) {
      const time = Date.parse(item.slot);
      const at = Date.parse(item.observed_at);
      if (!Number.isSafeInteger(time) || time % MINUTE !== 0 || at < time || at >= time + MINUTE ||
          !Number.isFinite(at) || at > asOf || !Number.isFinite(item.equity_usd) || item.equity_usd < 0) continue;
      // A timestamp may have a second representation. Withhold a conflicting ledger.
      if (result.has(time)) return null;
      result.set(time, { slot: time, at, equity: item.equity_usd });
    }
    return result;
  });
  if (marks.some(mark => mark === null || mark.size === 0)) return null;
  const shared = Array.from(marks[0]!.keys()).filter(slot => marks.every(mark => mark!.has(slot))).sort((a, b) => a - b);
  const history = shared.map(slot => {
    const exact = marks.map(mark => mark!.get(slot)!);
    return { slot, observedAt: Math.max(...exact.map(mark => mark.at)),
      equity: exact.reduce((sum, mark) => sum + mark.equity, 0) };
  });
  const first = history[0], last = history.at(-1);
  if (!first || !last || history.some(point => !Number.isFinite(point.equity))) return null;
  const contributions = new Map<string, { strategy: string; runs: number; change: number }>();
  if (first.slot !== last.slot) {
    runs.forEach((run, i) => {
      const marksForRun = marks[i]!;
      const change = marksForRun.get(last.slot)!.equity - marksForRun.get(first.slot)!.equity;
      const current = contributions.get(run.strategy) ?? { strategy: run.strategy, runs: 0, change: 0 };
      current.runs++;
      current.change += change;
      contributions.set(run.strategy, current);
    });
  }
  return {
    first, last, history, runs: runs.length,
    missing: (last.slot - first.slot) / MINUTE + 1 - history.length,
    contributions: Array.from(contributions.values()).sort((a, b) => b.change - a.change),
  };
}

/** Observed matched-mark window only; not a lifetime drawdown or an execution return. */
export function observedPaperWindow(history: readonly {slot:number;equity:number}[]) {
  if(history.length<2)return null;
  let peak=0,maxDrawdown=0,previous=-Infinity;
  for(const point of history){
    if(!Number.isSafeInteger(point.slot)||point.slot<=previous||!Number.isFinite(point.equity)||point.equity<0)return null;
    previous=point.slot;peak=Math.max(peak,point.equity);
    if(peak>0)maxDrawdown=Math.max(maxDrawdown,100*(peak-point.equity)/peak);
  }
  const first=history[0]!.equity,last=history[history.length-1]!.equity;
  if(peak===0||!Number.isFinite(last-first))return null;
  const changePct=first>0?100*(last-first)/first:null;
  return {change:last-first,changePct:changePct!==null&&Number.isFinite(changePct)?changePct:null,maxDrawdown};
}
