import { canonicalInstrumentId } from "./instrument-identity.ts";

/**
 * Pure identity and freshness gates for multimodel public read-model snapshots.
 * A hook may retain the previous asset's rows while switching symbols. Such
 * rows must never be presented as the newly selected asset's LIVE evidence.
 */
export function sameMultimodelInstrument(observed: unknown, selected: unknown): boolean {
  if (typeof observed !== "string" || typeof selected !== "string") return false;
  if (!observed.trim() || !selected.trim()) return false;
  return canonicalInstrumentId(observed).toUpperCase() === canonicalInstrumentId(selected).toUpperCase();
}

/**
 * A model observation is usable only when transport currently confirms access.
 * Cached rows, future timestamps and missing timestamps cannot be LIVE.
 */
export function currentMultimodelObservation(
  observedMs: number,
  now: number,
  maxAgeMs: number,
  transport: string,
): boolean {
  return transport === "LIVE"
    && Number.isFinite(observedMs)
    && observedMs > 0
    && Number.isFinite(now)
    && now > 0
    && Number.isFinite(maxAgeMs)
    && maxAgeMs > 0
    && observedMs <= now + 5_000
    && now - observedMs <= maxAgeMs;
}

/**
 * PostgREST may return more than one historical row per symbol. Keep the
 * newest valid observation, preferring genuinely current evidence over stale.
 * An invalid/future timestamp must not replace a good observed record.
 */
export function latestConsensusBySymbol<T extends {
  symbol: string;
  observed_at: string;
  fresh: boolean;
}>(rows: readonly T[], now: number): Record<string, T> {
  if (!Number.isFinite(now) || now <= 0) return {};
  const latest = new Map<string, { row: T; observedMs: number }>();
  for (const row of rows) {
    if (typeof row?.symbol !== "string" || !row.symbol.trim()) continue;
    const observedMs = Date.parse(row.observed_at);
    if (!Number.isFinite(observedMs) || observedMs <= 0 || observedMs > now + 5_000) continue;
    const previous = latest.get(row.symbol);
    if (!previous
      || (row.fresh && !previous.row.fresh)
      || (row.fresh === previous.row.fresh && observedMs > previous.observedMs)) {
      latest.set(row.symbol, { row, observedMs });
    }
  }
  return Object.fromEntries(Array.from(latest.entries(), ([symbol, record]) => [symbol, record.row] as const));
}
