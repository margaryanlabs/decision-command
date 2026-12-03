import { z } from "zod";
import { AUTO_CHART_INTERVALS } from "./auto-chart-analysis.ts";
import { chartCandleSourceForSymbol } from "./chart-venue-capabilities.ts";
import { isChartSetupCheckedPrefix, type TrackedChartSetup } from "./chart-decision-cockpit.ts";

const timestamp = z.number().int().min(1).max(253402300799998);
const label = z.string().min(1).max(512);
const snapshotSchema = z.object({
  version: z.literal(1),
  symbol: z.string().regex(/^[A-Za-z0-9@._:/-]{1,80}$/),
  interval: z.enum(["5m", "15m", "1h", "4h", "1d"]),
  source: z.enum(["Hyperliquid/candleSnapshot", "Binance/klines"]),
  origin: timestamp,
  frozen: z.array(z.tuple([timestamp, z.string().min(1).max(256)])).min(1).max(400),
  checked: z.array(z.tuple([timestamp, z.string().min(1).max(256)])).min(1).max(12).optional(),
  previousCheckedClose: timestamp.optional(),
  targets: z.array(z.object({ price: z.number().positive(), evidenceId: label })).max(40),
  scenario: z.object({
    id: label, category: z.enum(["PRIMARY", "ALTERNATIVE"]),
    direction: z.enum(["ABOVE", "BELOW"]),
    trigger: z.number().positive(), invalidation: z.number().positive().nullable(),
    confirmation: z.literal("TWO_FUTURE_CONSECUTIVE_CLOSES"), horizonBars: z.literal(12),
    createdAt: timestamp, source: z.literal("RECONSTRUCTED_CANDLE_SLICE"),
    algorithmVersion: z.literal("veto-conditional-scenarios/10.1"),
    state: z.literal("CONDITIONAL"),
    evidenceObjectId: label, opposingEvidenceObjectId: label.nullable(),
    contextKey: label, historicalOutcome: z.null(),
  }),
});

export function restoreCockpitObservation(value: unknown, market: string, timeframe: string): TrackedChartSetup | null {
  const result = snapshotSchema.safeParse(value);
  if (!result.success) return null;
  const { version: _version, frozen: bars, checked, previousCheckedClose, ...track } = result.data;
  const frozen = new Map(bars);
  const interval = AUTO_CHART_INTERVALS[track.interval];
  const closeAt = track.origin + 1;
  if (track.symbol !== market || track.interval !== timeframe || track.source !== chartCandleSourceForSymbol(market) ||
      closeAt % interval !== 0 || track.scenario.createdAt < track.origin ||
      track.scenario.createdAt >= closeAt + interval || !frozen.has(track.origin) ||
      frozen.size !== bars.length || bars.some(([time]) => time > track.origin || (time + 1) % interval !== 0)
      || (checked && !isChartSetupCheckedPrefix(track.origin, interval, checked))) return null;
  if (previousCheckedClose !== undefined) {
    const lastChecked = checked?.at(-1)?.[0];
    if (lastChecked === undefined || previousCheckedClose >= lastChecked ||
      (previousCheckedClose !== track.origin && !checked?.some(([time]) => time === previousCheckedClose))) return null;
  }
  const { invalidation, direction, trigger } = track.scenario;
  if (invalidation != null && (direction === "ABOVE" ? invalidation >= trigger : invalidation <= trigger)) return null;
  return {
    ...track, frozen, ...(checked ? { checked } : {}),
    ...(previousCheckedClose === undefined ? {} : { previousCheckedClose }),
  };
}

export function serializeCockpitObservation(track: TrackedChartSetup) {
  const value = { ...track, version: 1, frozen: [...track.frozen] };
  return restoreCockpitObservation(value, track.symbol, track.interval) ? value : null;
}
