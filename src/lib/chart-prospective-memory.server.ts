import "@tanstack/react-start/server-only";
import { createHash } from "node:crypto";
import { fetchCandles } from "../data/market/market-intelligence";
import { analyzeAutoChart, type AutoChartInterval } from "../domain/auto-chart-analysis";
import { analyzeChartStructure } from "../domain/veto-charts-structure";
import { buildChartIntelligence, type ChartContext } from "../domain/chart-intelligence";
import { buildScenarioResearch } from "../domain/chart-scenario-research";
import {
  prepareProspectiveSnapshot,
  type MemoryInterval,
  type MemorySymbol,
  type MemoryHypothesis,
} from "../domain/chart-prospective-memory";
import { resolvePublicSupabaseConfig } from "./supabase-public-config";

const sha = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

const readConfig = () => {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) return null;
  const { url } = resolvePublicSupabaseConfig(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  );
  if (!url.startsWith("https://")) return null;
  return { url, secret };
};

async function storageRequest(
  path: string,
  method: "GET" | "POST",
  body?: object,
) {
  const config = readConfig();
  if (!config) return { status: "NOT_CONFIGURED" as const };
  const response = await fetch(config.url + "/rest/v1/" + path, {
    method,
    signal: AbortSignal.timeout(8_000),
    headers: {
      apikey: config.secret,
      Authorization: `Bearer ${config.secret}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      Prefer: method === "POST" ? "return=representation" : "count=none",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (response.status === 409) return { status: "ALREADY_RECORDED" as const };
  if (!response.ok) return { status: "STORE_UNAVAILABLE" as const };
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) return { status: "STORE_UNAVAILABLE" as const };
  return { status: "OK" as const, rows };
}

/** Server recomputes candles, evidence and scenarios. No caller-provided
 * price, past timestamp, hypothesis, outcome or market object is accepted. */
export async function issueProspectiveChartReceipt(args: {
  ownerId: string;
  symbol: MemorySymbol;
  interval: MemoryInterval;
}) {
  if (!readConfig()) return { status: "NOT_CONFIGURED" as const };
  const bars = await fetchCandles(args.symbol, args.interval, 240, AbortSignal.timeout(12_000));
  // The claimed issuance clock must be AFTER receipt of the source response.
  const issuedAtMs = Date.now();
  const result = analyzeAutoChart(bars, args.interval as AutoChartInterval, issuedAtMs);
  if (result.status !== "READY" || !result.lastCloseTime || !result.latestPrice)
    return { status: "SOURCE_UNAVAILABLE" as const };
  const structure = analyzeChartStructure(result);
  const asOf = result.lastCloseTime + 1;
  const objects = buildChartIntelligence(result, structure, args.symbol, args.interval, asOf);
  const context: ChartContext = {
    symbol: args.symbol, interval: args.interval, asOf, result, structure,
    objects, replaying: false, selectedObjectId: null,
  };
  const hypotheses: MemoryHypothesis[] = buildScenarioResearch(context)
    .filter((candidate) =>
      candidate.state === "CONDITIONAL" && candidate.evidenceIds.length > 0 &&
      (candidate.direction === "neutral" ||
        (candidate.scenario?.trigger != null &&
          (candidate.direction === "bullish"
            ? candidate.scenario.trigger > result.latestPrice!
            : candidate.scenario.trigger < result.latestPrice!))),
    )
    .map((candidate) => ({
      direction: candidate.direction,
      trigger: candidate.scenario?.trigger ?? null,
      invalidation: candidate.scenario?.invalidation ?? null,
      lower: candidate.lower,
      upper: candidate.upper,
      evidenceIds: candidate.evidenceIds,
      method: candidate.method,
      horizonBars: 12,
    }));
  const snapshot = prepareProspectiveSnapshot({
    symbol: args.symbol, interval: args.interval, status: result.status,
    issuedAtMs,
    observedCloseMs: result.lastCloseTime,
    observedPrice: result.latestPrice,
    sourceBars: result.rows,
    hypotheses,
  });
  if (!snapshot) return { status: "NO_CAPTUREABLE_SCENARIO" as const };
  const sourceSha = sha(snapshot.sourceBars);
  const receiptSha = sha({ ...snapshot, sourceSha });
  const storage = await storageRequest("veto_chart_prospective_receipts", "POST", {
    owner_id: args.ownerId,
    issued_at_ms: snapshot.issuedAtMs,
    observed_close_at: new Date(snapshot.observedCloseMs).toISOString(),
    symbol: snapshot.symbol,
    timeframe: snapshot.interval,
    source: snapshot.source,
    methodology: snapshot.method,
    horizon_bars: snapshot.horizonBars,
    observed_price: snapshot.observedPrice,
    source_sha256: sourceSha,
    receipt_sha256: receiptSha,
    source_bars: snapshot.sourceBars,
    hypotheses: snapshot.hypotheses,
  });
  if (storage.status !== "OK") return { status: storage.status };
  const first = storage.rows[0] as Record<string, unknown> | undefined;
  if (!first || typeof first["receipt_id"] !== "string")
    return { status: "STORE_UNAVAILABLE" as const };
  return {
    status: "RECORDED" as const,
    receiptId: first["receipt_id"],
    recordedAt: first["recorded_at"],
    observedCloseMs: snapshot.observedCloseMs,
    hypothesisCount: snapshot.hypotheses.length,
  };
}

export async function listProspectiveChartReceipts(ownerId: string) {
  if (!readConfig()) return { status: "NOT_CONFIGURED" as const };
  const params = new URLSearchParams({
    select: "receipt_id,recorded_at,observed_close_at,symbol,timeframe,observed_price,hypotheses,receipt_sha256",
    owner_id: "eq." + ownerId,
    order: "recorded_at.desc",
    limit: "20",
  });
  const result = await storageRequest("veto_chart_prospective_receipts?" + params, "GET");
  return result.status === "OK" ? { status: "OK" as const, receipts: result.rows } : result;
}
