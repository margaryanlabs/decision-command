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
