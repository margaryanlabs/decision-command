import type { PaperDockRun } from "./veto-charts-v129-paper-dock.ts";

type PaperChange = {
  key: string;
  runId: string;
  symbol: string;
  strategy: string;
  recordedAt: number;
} & (
  { kind: "fill"; action: "BUY" | "CLOSE" } |
  { kind: "decision"; from: string; to: string }
);

/** Compares only the server's bounded read for one owner. Record time controls
 * inclusion. A late older observation never rewrites an earlier transition. */
export function paperChangesSince(runs: readonly PaperDockRun[], since: number, until: number) {
  const changes: PaperChange[] = [];
  if (!Number.isFinite(since) || !Number.isFinite(until) || since >= until) return changes;

  for (const run of runs) {
    if (!run.activity) continue;
    const identity = { runId: run.id, symbol: run.symbol, strategy: run.strategy };
    const fillObservations = new Set<string>();

    for (const fill of run.activity.fills) {
      const recordedAt = Date.parse(fill.recorded_at);
      const observedAt = Date.parse(fill.observed_at);
      if (!(observedAt <= recordedAt && recordedAt <= until)) continue;
      fillObservations.add(observedAt + "/" + fill.action);
      if (recordedAt > since) {
        changes.push({ ...identity, key: run.id + "/fill/" + fill.id, kind: "fill", action: fill.action, recordedAt });
      }
    }

    const chronological = run.activity.ticks.map(tick => ({
      slot: tick.slot, decision: tick.decision.trim(),
      observedAt: Date.parse(tick.observed_at), recordedAt: Date.parse(tick.recorded_at),
    })).filter(tick => tick.decision && tick.observedAt <= tick.recordedAt && tick.recordedAt <= until)
      .sort((a, b) => a.recordedAt - b.recordedAt || a.observedAt - b.observedAt || a.slot.localeCompare(b.slot));

    let previous: typeof chronological[number] | undefined;
    for (const tick of chronological) {
      if (previous && tick.observedAt <= previous.observedAt) continue;
      if (previous && tick.decision !== previous.decision && tick.recordedAt > since &&
          !fillObservations.has(tick.observedAt + "/" + tick.decision)) {
        changes.push({ ...identity, key: run.id + "/decision/" + tick.slot, kind: "decision",
          from: previous.decision, to: tick.decision, recordedAt: tick.recordedAt });
      }
      previous = tick;
    }
  }

  return changes.sort((a, b) => b.recordedAt - a.recordedAt || a.key.localeCompare(b.key));
}
