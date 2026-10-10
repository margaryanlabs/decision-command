/**
 * Alpha Factory automated research intake. Research-only.
 *
 * Accept ONLY a bounded public Kraken spot OHLC response from the read-only
 * collector. Any invalid, stale, incomplete or discontinuous source fails closed.
 * No order execution, venue account credentials or model promotion.
 */
import { evaluateArena, type Candle, type ArenaReport } from "./alpha-factory.ts";

export const PUBLIC_CANDLE_INTERVAL_MS = 3_600_000;
export const RESEARCH_PROTOCOL_VERSION = "alpha-factory-observed-snapshot-v1";
export type PublicDatasetSource = "KRAKEN_PUBLIC_SPOT_XBTUSD_1H";
export interface Intake {
  candles: Candle[];
  source: PublicDatasetSource;
  latestClosedAt: string;
  earliestObservedAt: string;
  closedBars: number;
  droppedUncommitted: true;
  intervalMs: number;
}
function finitePositive(value: unknown): number {
  // Market API numeric strings are allowed; booleans, null and blanks are not.
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) {
    throw new Error("Invalid public OHLC numeric field");
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid public OHLC numeric field");
  return n;
}
function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function validateKrakenSnapshot(payload: unknown, observedAtMs: number): Intake {
  if (!Number.isFinite(observedAtMs) || observedAtMs < 1_600_000_000_000) {
    throw new Error("Invalid observation clock");
  }
  if (!isObject(payload) || !Array.isArray(payload["error"]) || payload["error"].length ||
      !isObject(payload["result"])) throw new Error("Kraken public API returned an error or malformed payload");
  const keys = Object.keys(payload["result"]).filter((key) => key !== "last");
  // A valid single-pair response is not enough: reject unexpected symbols.
  if (keys.length !== 1 || !["XXBTZUSD", "XBTUSD", "XBT/USD"].includes(keys[0]!) ||
      !Array.isArray(payload["result"][keys[0]!])) {
    throw new Error("Kraken OHLC expected exactly one pair");
  }
  const raw = payload["result"][keys[0]!] as unknown[];
  if (raw.length < 301 || raw.length > 721) {
    throw new Error("Kraken OHLC requires 301–721 rows including forming candle");
  }
  // Kraken ALWAYS includes the still-forming final candle. Exclude it even if
  // the local wall clock suggests the candle is complete.
  const closed = raw.slice(0, -1);
  const candles: Candle[] = [];
  for (const entry of closed) {
    if (!Array.isArray(entry) || entry.length < 8) throw new Error("Malformed Kraken OHLC tuple");
    const sec = entry[0];
    if (!Number.isInteger(sec) || sec <= 0) throw new Error("Invalid OHLC open time");
    const time = (sec as number) * 1000;
    const open = finitePositive(entry[1]), high = finitePositive(entry[2]);
    const low = finitePositive(entry[3]), close = finitePositive(entry[4]);
    // Require known positive volume and count; this product is BTC/USD spot.
    const volume = finitePositive(entry[6]);
    const trades = finitePositive(entry[7]);
    if (volume <= 0 || trades < 1 || time % PUBLIC_CANDLE_INTERVAL_MS !== 0 ||
        low > Math.min(open, close) || high < Math.max(open, close) || low > high) {
      throw new Error("OHLCV failed integrity constraints");
    }
    if (time + PUBLIC_CANDLE_INTERVAL_MS > observedAtMs ||
        (candles.length && time - candles[candles.length - 1]!.time !== PUBLIC_CANDLE_INTERVAL_MS)) {
      throw new Error("Kraken OHLC has a gap, overlap or not-yet-closed bar");
    }
    candles.push({ time, open, high, low, close });
  }
  if (candles.length < 300) throw new Error("Insufficient closed data for research");
  const latest = candles[candles.length - 1]!;
  if (observedAtMs - (latest.time + PUBLIC_CANDLE_INTERVAL_MS) > 3 * PUBLIC_CANDLE_INTERVAL_MS) {
    throw new Error("Public OHLC data is stale");
  }
  return {
    candles,
    source: "KRAKEN_PUBLIC_SPOT_XBTUSD_1H",
    latestClosedAt: new Date(latest.time + PUBLIC_CANDLE_INTERVAL_MS).toISOString(),
    earliestObservedAt: new Date(candles[0]!.time).toISOString(),
    closedBars: candles.length,
    droppedUncommitted: true,
    intervalMs: PUBLIC_CANDLE_INTERVAL_MS,
  };
}

export interface SnapshotAssessment {
  protocolVersion: typeof RESEARCH_PROTOCOL_VERSION;
  dataSource: PublicDatasetSource;
  dataProvenance: {
    datasetSha256: string;
    observedAt: string;
    firstCandle: string;
    lastClosedAt: string;
    candles: number;
    intervalMs: number;
    lastCandleExcluded: true;
  };
  researchState: "EXPLORATORY_NOT_VALIDATED";
  permission: "RESEARCH_ONLY";
  capitalPermission: "NONE";
  executionPermission: "NONE";
  proposedModelPromotion: "BLOCKED";
  paperTradingStatus: "NOT_RUNNING";
  experiment: ArenaReport;
  sensitivity: { scenarioCostBps: number; topValidationReturnPct: number; meanValidationReturnPct: number }[];
  editorial: {
    title: string;
    limitations: string[];
    nextActions: string[];
  };
}
export function buildReadOnlySnapshot(
  intake: Intake,
  datasetSha256: string,
  observedAtMs: number,
): SnapshotAssessment {
  if (!/^[a-f0-9]{64}$/.test(datasetSha256)) throw new Error("Data hash missing or invalid");
  if (!Number.isFinite(observedAtMs)) throw new Error("Clock unavailable");
  const scenarios = [0, 9, 25] as const;
  const assessments = scenarios.map((cost) => evaluateArena(intake.candles, "USER_CSV", cost));
  const main = assessments[1]!;
  return {
    protocolVersion: RESEARCH_PROTOCOL_VERSION,
    dataSource: intake.source,
    dataProvenance: {
      datasetSha256,
      observedAt: new Date(observedAtMs).toISOString(),
      firstCandle: intake.earliestObservedAt,
      lastClosedAt: intake.latestClosedAt,
      candles: intake.closedBars,
      intervalMs: intake.intervalMs,
      lastCandleExcluded: true,
    },
    researchState: "EXPLORATORY_NOT_VALIDATED",
    permission: "RESEARCH_ONLY",
    capitalPermission: "NONE",
    executionPermission: "NONE",
    proposedModelPromotion: "BLOCKED",
    paperTradingStatus: "NOT_RUNNING",
    experiment: main,
    sensitivity: assessments.map((report, index) => {
      const values = report.strategies.map((row) => row.validationReturnPct);
      return {
        scenarioCostBps: scenarios[index]!,
        topValidationReturnPct: Math.max(...values),
        meanValidationReturnPct: values.reduce((sum, val) => sum + val, 0) / values.length,
      };
    }),
    editorial: {
      title: "Kraken BTC/USD hourly public-candle snapshot — exploratory strategy research",
      limitations: [
        "This is a backward-looking overlapping rolling window, not prospective paper execution.",
        "All nine candidates were specified before this cycle; no model retraining or alpha discovery occurred.",
        "Ranking candidates after viewing the validation window introduces selection bias; sealed 20% was not scored.",
        "Funding, borrow, spread dynamics, latency, impact, maker/taker differences and fill capacity are not modeled.",
        "No significance test, multiple-comparison adjustment, alpha claim or trade recommendation.",
        "Daily snapshots overlap heavily; never treat repeated rankings as statistically independent trials.",
      ],
      nextActions: [
        "Independent point-in-time research bridge from Financial Frontier and review protocol.",
        "Persist immutable forward signals and later fills before claiming paper track records.",
        "External untouched holdout and multiple-testing review before governance consideration.",
      ],
    },
  };
}
