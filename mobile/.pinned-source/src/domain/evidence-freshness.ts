import type { MarketSnapshot } from "./trading.ts";

/** Time and scale contracts shared by every VETO decision surface. */
export const ADMISSION_MAX_AGE_MS = 20_000;
export const SAFETY_MAX_AGE_MS = 15_000;
export const HEARTBEAT_MAX_AGE_MS = 45_000;
export const MAX_CLOCK_SKEW_MS = 1_000;

export function timestampMs(value: unknown): number | null {
  if (typeof value !== "string" || !/T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function evidenceFresh(
  observedAt: unknown,
  now: number,
  maxAgeMs: number,
  expiresAt?: unknown,
): boolean {
  const observed = timestampMs(observedAt);
  if (
    observed === null ||
    !Number.isFinite(now) ||
    now <= 0 ||
    !Number.isFinite(maxAgeMs) ||
    maxAgeMs <= 0
  )
    return false;
  if (observed > now + MAX_CLOCK_SKEW_MS || now - observed > maxAgeMs) return false;
  if (expiresAt !== undefined) {
    const expires = timestampMs(expiresAt);
    if (expires === null || expires <= now || expires <= observed) return false;
  }
  return true;
}

export function finiteRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

/** Admission confidence is a fraction; coverage and integrity are already percentages. */
export const confidencePercent = (value: unknown): number | null =>
  finiteRange(value, 0, 1) ? value * 100 : null;
export const scorePercent = (value: unknown): number | null =>
  finiteRange(value, 0, 100) ? value : null;

export function latestByKey<T>(
  rows: readonly T[],
  key: (row: T) => string,
  time: (row: T) => unknown,
): Record<string, T> {
  const latest: Record<string, T> = Object.create(null);
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    const previous = latest[id];
    if (
      !previous ||
      (timestampMs(time(row)) ?? -Infinity) > (timestampMs(time(previous)) ?? -Infinity)
    )
      latest[id] = row;
  }
  return latest;
}

export function newestTimestamp(values: unknown[]): number {
  return values.reduce<number>((latest, value) => Math.max(latest, timestampMs(value) ?? 0), 0);
}

/** Trust each asset's own quote and context; another symbol's tick cannot refresh it. */
export function marketEvidenceFresh(
  market: MarketSnapshot,
  connection: string,
  now: number,
): boolean {
  const priceAt = market.provenance?.priceObservedAt ?? 0;
  const contextAt = market.provenance?.observedAt ?? 0;
  return (
    (connection === "LIVE" || connection === "POLLING") &&
    market.provenance?.source === "HYPERLIQUID" &&
    Number.isFinite(now) &&
    now > 0 &&
    priceAt > 0 &&
    priceAt <= now + MAX_CLOCK_SKEW_MS &&
    now - priceAt <= 15_000 &&
    contextAt > 0 &&
    contextAt <= now + MAX_CLOCK_SKEW_MS &&
    now - contextAt <= 45_000 &&
    Number.isFinite(market.price) &&
    market.price > 0
  );
}
