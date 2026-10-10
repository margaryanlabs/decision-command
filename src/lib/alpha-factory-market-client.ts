import type { Candle } from "./alpha-factory";

/**
 * Client acceptance boundary for a read-only local experiment.
 * An API response is not a validated scientific discovery or signed report.
 */
export interface BrowserMarketSnapshot {
  ok: true;
  source: "KRAKEN_PUBLIC_SPOT_XBTUSD_1H";
  authority: "RESEARCH_ONLY";
  observedAt: string;
  firstOpenAt: string;
  latestClosedAt: string;
  lastCandleExcluded: true;
  datasetSha256: string;
  candles: Candle[];
  closedBars: number;
  intervalMs: number;
}
function record(x: unknown): x is Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
export function parseBrowserMarketSnapshot(value: unknown, nowMs: number): BrowserMarketSnapshot {
  if (!record(value) || value["ok"] !== true ||
      value["source"] !== "KRAKEN_PUBLIC_SPOT_XBTUSD_1H" ||
      value["authority"] !== "RESEARCH_ONLY" || value["lastCandleExcluded"] !== true ||
      value["intervalMs"] !== 3_600_000 ||
      typeof value["datasetSha256"] !== "string" ||
      !/^[a-f0-9]{64}$/.test(value["datasetSha256"])) {
    throw new Error("The market source metadata could not be verified");
  }
  const rows = value["candles"];
  if (!Array.isArray(rows) || rows.length < 300 || rows.length > 720 ||
      value["closedBars"] !== rows.length) {
    throw new Error("The market sample is missing or incomplete");
  }
  const observedAt = Date.parse(String(value["observedAt"]));
  const startAt = Date.parse(String(value["firstOpenAt"]));
  const latestClosedAt = Date.parse(String(value["latestClosedAt"]));
  if (!Number.isFinite(nowMs) || !Number.isFinite(observedAt) ||
      !Number.isFinite(startAt) || !Number.isFinite(latestClosedAt) ||
      observedAt > nowMs + 60_000 || nowMs - observedAt > 600_000 ||
      observedAt < latestClosedAt ||
      observedAt - latestClosedAt > 3 * 3_600_000) {
    throw new Error("The public observation is stale or has invalid time boundaries");
  }
  let previous = -Infinity;
  for (const [index, row] of rows.entries()) {
    if (!record(row) || typeof row["time"] !== "number" ||
        row["time"] % 3_600_000 !== 0 ||
        !["open", "high", "low", "close"].every((key) =>
          typeof row[key] === "number" && Number.isFinite(row[key]) && (row[key] as number) > 0) ||
        (row["high"] as number) < Math.max(row["open"] as number, row["low"] as number, row["close"] as number) ||
        (row["low"] as number) > Math.min(row["open"] as number, row["close"] as number) ||
        (index > 0 && row["time"] - previous !== 3_600_000)) {
      throw new Error("Public data contains an untrusted OHLC sample");
    }
    previous = row["time"];
  }
  if ((rows[0] as Candle).time !== startAt ||
      (rows[rows.length - 1] as Candle).time + 3_600_000 !== latestClosedAt) {
    throw new Error("Public candle chronology does not match its provenance");
  }
  return value as unknown as BrowserMarketSnapshot;
}
export async function acceptBrowserMarketSnapshot(
  value: unknown,
  digestFn: (data: Uint8Array) => Promise<string>,
  nowMs = Date.now(),
): Promise<BrowserMarketSnapshot> {
  const response = parseBrowserMarketSnapshot(value, nowMs);
  const actual = await digestFn(new TextEncoder().encode(JSON.stringify(response.candles)));
  if (actual !== response.datasetSha256) throw new Error("Public dataset fingerprint does not match");
  return response;
}
