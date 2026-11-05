import "@tanstack/react-start/server-only";
import { shaRecordSource, shaIssuedReceipt, verifyRecordedReceipt } from "./chart-receipt-integrity";
import { fetchCandles } from "../data/market/market-intelligence";
import { resolvePublicSupabaseConfig } from "./supabase-public-config";
import { fetchHistoricalOutcomeWindow } from "./chart-historical-candles.server";
import { analyzeAutoChart, type AutoChartInterval } from "../domain/auto-chart-analysis";
import { analyzeChartStructure } from "../domain/veto-charts-structure";
import { buildChartIntelligence, type ChartContext } from "../domain/chart-intelligence";
import { buildScenarioResearch } from "../domain/chart-scenario-research";
import {
  prepareProspectiveSnapshot,
  assessProspectiveHypothesis,
  type ProspectiveSnapshot,
  type MemoryInterval,
  type MemorySymbol,
  type MemoryHypothesis,
} from "../domain/chart-prospective-memory";


const readConfig = () => {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const raw = process.env.SUPABASE_URL;
  if (!secret || !raw) return null;
  try {
    const target = new URL(raw);
    const authProject = new URL(resolvePublicSupabaseConfig(
      process.env.VITE_SUPABASE_URL,
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    ).url);
    // Prevent cross-project JWT ownership confusion and leaking a privileged
    // credential to an arbitrary HTTPS URL from a bad environment variable.
    if (
      target.protocol !== "https:" ||
      !/^[a-z0-9-]+\.supabase\.co$/i.test(target.hostname) ||
      target.origin !== authProject.origin ||
      target.username || target.password || target.search || target.hash ||
      target.pathname !== "/"
    ) return null;
    return { url: target.origin, secret };
  } catch { return null; }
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

/** Deliberate rollout gate: never enable private evidence writes by simply
 * shipping a route or configuring a service-role key. */
const writesEnabled = () =>
  process.env["VETO_CHART_MEMORY_WRITE_ENABLED"] === "true";

/** Server recomputes candles, evidence and scenarios. No caller-provided
 * price, past timestamp, hypothesis, outcome or market object is accepted. */
export async function issueProspectiveChartReceipt(args: {
  ownerId: string;
  symbol: MemorySymbol;
  interval: MemoryInterval;
}) {
  if (!writesEnabled()) return { status: "WRITE_DISABLED" as const };
  if (!readConfig()) return { status: "NOT_CONFIGURED" as const };
  // Durable owner/symbol/timeframe cooldown before the external source fetch.
  // Unique receipt constraints remain the final concurrency/idempotency gate.
  const recent = await storageRequest(
    "veto_chart_prospective_receipts?" + new URLSearchParams({
      select: "recorded_at",
      owner_id: "eq." + args.ownerId,
      symbol: "eq." + args.symbol,
      timeframe: "eq." + args.interval,
      order: "recorded_at.desc",
      limit: "1",
    }), "GET",
  );
  if (recent.status !== "OK") return { status: recent.status };
  const latest = (recent.rows[0] as {recorded_at?: string} | undefined)?.recorded_at;
  if (latest && Number.isFinite(Date.parse(latest)) &&
      Date.now() - Date.parse(latest) < 60_000)
    return { status: "TOO_SOON" as const };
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
  const sourceSha = shaRecordSource(snapshot.sourceBars);
  const receiptSha = shaIssuedReceipt(args.ownerId, snapshot, sourceSha);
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

/** The history UI and Ask VETO only see source-integrity-checked receipts. */
function reconstructStoredSnapshot(row: Record<string, unknown>): ProspectiveSnapshot | null {
  if (
    typeof row["owner_id"] !== "string" ||
    row["owner_id"].length < 20 ||
    row["source"] !== "Hyperliquid/candleSnapshot" ||
    row["methodology"] !== "veto-market-memory/1.0" ||
    row["horizon_bars"] !== 12
  ) return null;
  const snapshot = prepareProspectiveSnapshot({
    symbol: row["symbol"],
    interval: row["timeframe"],
    status: "READY",
    issuedAtMs: row["issued_at_ms"] as number,
    observedCloseMs: Date.parse(String(row["observed_close_at"])),
    observedPrice: row["observed_price"] as number,
    sourceBars: row["source_bars"] as ProspectiveSnapshot["sourceBars"],
    hypotheses: row["hypotheses"] as ProspectiveSnapshot["hypotheses"],
  });
  if (!snapshot || !verifyRecordedReceipt({
    ownerId: row["owner_id"] as string,
    snapshot,
    sourceSha: row["source_sha256"] as string,
    receiptSha: row["receipt_sha256"] as string,
  })) return null;
  return snapshot;
}

export async function listProspectiveChartReceipts(ownerId: string) {
  if (!readConfig()) return { status: "NOT_CONFIGURED" as const };
  const params = new URLSearchParams({
    select: "receipt_id,owner_id,recorded_at,issued_at_ms,observed_close_at,symbol,timeframe,source,methodology,horizon_bars,observed_price,source_bars,source_sha256,hypotheses,receipt_sha256",
    owner_id: "eq." + ownerId,
    order: "recorded_at.desc",
    limit: "20",
  });
  const result = await storageRequest("veto_chart_prospective_receipts?" + params, "GET");
  if (result.status !== "OK") return result;
  const raw = result.rows as Array<Record<string, unknown>>;
  // Don't quietly hide corrupt records: a broken receipt invalidates the
  // integrity of the requested historical read and must be disclosed.
  if (raw.some((row) =>
    row["owner_id"] !== ownerId || reconstructStoredSnapshot(row) === null))
    return { status: "RECEIPT_INTEGRITY_FAILED" as const };
  const receipts = raw.map((row) => ({
    receipt_id: row["receipt_id"],
    recorded_at: row["recorded_at"],
    observed_close_at: row["observed_close_at"],
    symbol: row["symbol"],
    timeframe: row["timeframe"],
    observed_price: row["observed_price"],
    hypotheses: row["hypotheses"],
    receipt_sha256: row["receipt_sha256"],
  }));
  const ids = receipts.map((row) => row["receipt_id"])
    .filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id));
  if (!ids.length) return { status: "OK" as const, receipts: [] };
  const outcomes = await storageRequest(
    "veto_chart_prospective_outcomes?" + new URLSearchParams({
      select: "receipt_id,direction,result,recorded_at,evaluated_through",
      receipt_id: "in.(" + ids.join(",") + ")",
      order: "recorded_at.desc",
    }),
    "GET",
  );
  if (outcomes.status !== "OK") return { status: outcomes.status };
  return {
    status: "OK" as const,
    receipts: receipts.map((receipt) => ({
      ...receipt,
      outcomes: outcomes.rows.filter((outcome) =>
        (outcome as Record<string, unknown>)["receipt_id"] === receipt["receipt_id"]),
    })),
  };
}

/** On-demand factual outcome check. A missing/gapped source NEVER becomes a
 * scored loss, and there is no background performance claim. */
export async function assessRecordedChartHypotheses(ownerId: string, receiptId: string) {
  if (!writesEnabled()) return { status: "WRITE_DISABLED" as const };
  if (!readConfig()) return { status: "NOT_CONFIGURED" as const };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receiptId))
    return { status: "INVALID_RECEIPT" as const };
  const query = new URLSearchParams({
    select: "*", owner_id: "eq." + ownerId, receipt_id: "eq." + receiptId, limit: "1",
  });
  const stored = await storageRequest("veto_chart_prospective_receipts?" + query, "GET");
  if (stored.status !== "OK") return { status: stored.status };
  const row = stored.rows[0] as Record<string, unknown> | undefined;
  if (!row) return { status: "NOT_FOUND" as const };
  if (row["owner_id"] !== ownerId)
    return { status: "RECEIPT_INTEGRITY_FAILED" as const };
  const snapshot = reconstructStoredSnapshot(row);
  if (!snapshot) return { status: "RECEIPT_INTEGRITY_FAILED" as const };
  const existing = await storageRequest(
    "veto_chart_prospective_outcomes?" + new URLSearchParams({
      select: "direction,result,recorded_at", receipt_id: "eq." + receiptId,
    }), "GET",
  );
  if (existing.status !== "OK") return { status: existing.status };
  if (existing.rows.length) {
    const names = new Set(existing.rows.map((row) =>
      (row as Record<string, unknown>)["direction"]));
    if (existing.rows.length !== snapshot.hypotheses.length ||
        snapshot.hypotheses.some((item) => !names.has(item.direction)))
      return { status: "PARTIAL_OUTCOME_STATE" as const };
    return { status: "ALREADY_ASSESSED" as const, outcomes: existing.rows };
  }
  const evaluatedAtMs = Date.now();
  const horizonMs = snapshot.observedCloseMs + snapshot.horizonBars *
    ({ "5m": 300000, "15m": 900000, "1h": 3600000, "4h": 14400000, "1d": 86400000 }[snapshot.interval]);
  if (evaluatedAtMs < horizonMs)
    return { status: "HORIZON_PENDING" as const, dueAt: new Date(horizonMs).toISOString() };
  // Exact historical fetch works even when the observation has rolled off
  // the exchange's latest-240-bar response. Never use today's rolling chart
  // as a stand-in for an old prospective receipt.
  const window = await fetchHistoricalOutcomeWindow(snapshot, evaluatedAtMs);
  if (window.status !== "OK") return { status: window.status };
  const future = window.futureBars;
  const results = snapshot.hypotheses.map((hypothesis) => ({
    direction: hypothesis.direction,
    result: assessProspectiveHypothesis({
      snapshot, hypothesis, futureBars: future, evaluatedAtMs,
    }),
  }));
  if (results.some((item) => item.result === "PENDING" || item.result === "CENSORED"))
    return { status: "EVIDENCE_INCOMPLETE" as const };
  const observationHash = shaRecordSource(future);
  const inserted = await storageRequest("veto_chart_prospective_outcomes", "POST",
    results.map((item) => ({
      receipt_id: receiptId,
      direction: item.direction,
      result: item.result,
      observed_source: "Hyperliquid/candleSnapshot",
      evaluated_through: new Date(future.at(-1)!.closeTime).toISOString(),
      observation_sha256: observationHash,
      future_bars: future,
      methodology: "veto-market-memory-evaluator/1.0",
    })),
  );
  if (inserted.status === "ALREADY_RECORDED") {
    // Another authorized evaluator may have won the unique(receipt,direction)
    // race. Accept only an entire sealed set; partial writes fail closed.
    const retry = await storageRequest(
      "veto_chart_prospective_outcomes?" + new URLSearchParams({
        select: "direction,result,recorded_at",
        receipt_id: "eq." + receiptId,
      }), "GET",
    );
    if (retry.status !== "OK") return { status: retry.status };
    const actual = retry.rows as Array<{direction?: string;result?: string}>;
    const byDirection = new Map(actual.map((item) => [item.direction, item.result]));
    const complete = actual.length === snapshot.hypotheses.length &&
      snapshot.hypotheses.every((item) => byDirection.has(item.direction));
    return complete
      ? { status: "ALREADY_ASSESSED" as const, outcomes: actual }
      : { status: "PARTIAL_OUTCOME_STATE" as const };
  }
  if (inserted.status !== "OK") return { status: inserted.status };
  return { status: "ASSESSED" as const, outcomes: results };
}
