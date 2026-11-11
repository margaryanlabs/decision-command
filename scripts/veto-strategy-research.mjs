/** Reproduce all preselected BTC/ETH windows and all three cost presets.
 * --capture downloads PUBLIC candles only; never overwrites an existing dataset.
 * Node 24: node --use-env-proxy --experimental-strip-types scripts/veto-strategy-research.mjs --capture
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  validateStrategies,
  validateValidationCandles,
  VALIDATION_COST_PRESETS,
} from "../src/domain/veto-charts-v113-validation.ts";
import {
  createStrategyDatasetReceipt,
  buildStrategyResearchPassport,
} from "../src/domain/veto-charts-strategy-passport.ts";
import { DONCHIAN_RESEARCH_SPEC } from "../src/domain/veto-charts-strategy-registry.ts";
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = root + "tests/fixtures/strategy-registry/";
const endpoint = "https://api.hyperliquid.xyz/info",
  hour = 3_600_000;
const sha = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function decodeResearchCapture(capture, expectedSymbol) {
  const req = capture?.request?.req;
  if (
    capture?.source !== endpoint ||
    capture.request.type !== "candleSnapshot" ||
    req?.coin !== expectedSymbol ||
    req.interval !== "1h" ||
    !Number.isSafeInteger(req.endTime) ||
    req.startTime !== req.endTime - 480 * hour ||
    !Number.isSafeInteger(capture.receivedAt) ||
    capture.receivedAt < req.endTime ||
    !Array.isArray(capture.rows) ||
    capture.rows.length > 482 ||
    capture.rowsSha256 !== sha(capture.rows)
  )
    throw Error("INVALID_CAPTURE_IDENTITY_OR_HASH");
  const first = Math.floor(req.startTime / hour) * hour;
  const bars = capture.rows.map((r) => {
    if (
      r?.s !== expectedSymbol ||
      r.i !== "1h" ||
      ![r.o, r.h, r.l, r.c, r.v].every((x) => typeof x === "string" && x.trim() !== "") ||
      !Number.isInteger(r.n) ||
      r.t < first ||
      r.t > req.endTime
    )
      throw Error("INVALID_CAPTURE_ROW");
    return {
      openTime: r.t,
      closeTime: r.T,
      open: Number(r.o),
      high: Number(r.h),
      low: Number(r.l),
      close: Number(r.c),
      volume: Number(r.v),
      trades: r.n,
    };
  });
  const checked = validateValidationCandles(bars, hour, req.endTime);
  if (!checked.valid || checked.closed.length < 280)
    throw Error("CAPTURE_BLOCKED: " + checked.reason);
  return bars;
}
export async function runRecordedResearch({ capture = false } = {}) {
  mkdirSync(dir, { recursive: true });
  const datasets = [];
  for (const symbol of ["BTC", "ETH"]) {
    const path = dir + `hyperliquid-${symbol.toLowerCase()}-1h-20261111.json`;
    if (capture) {
      if (existsSync(path)) throw Error("REFUSE_TO_OVERWRITE_RECORDED_DATASET: " + path);
      const endTime = Date.now();
      const request = {
        type: "candleSnapshot",
        req: { coin: symbol, interval: "1h", startTime: endTime - 480 * hour, endTime },
      };
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw Error(`HISTORY_BLOCKED_HTTP_${response.status}`);
      const rows = await response.json();
      const recorded = {
        source: endpoint,
        request,
        receivedAt: Date.now(),
        rowsSha256: sha(rows),
        rows,
      };
      decodeResearchCapture(recorded, symbol);
      writeFileSync(path, JSON.stringify(recorded, null, 2) + "\n", { flag: "wx" });
    }
    const recorded = JSON.parse(readFileSync(path, "utf8"));
    const bars = decodeResearchCapture(recorded, symbol),
      asOf = recorded.request.req.endTime;
    const receipt = await createStrategyDatasetReceipt(bars, {
      source: "HYPERLIQUID_PUBLIC_INFO",
      symbol,
      interval: "1h",
      asOf,
    });
    const scenarios = await Promise.all(Object.entries(VALIDATION_COST_PRESETS).map(async ([name, costs]) => {
      const report = validateStrategies(bars, {
        symbol,
        interval: "1h",
        asOf,
        costs,
        includeDonchian: true,
      });
      const passport = await buildStrategyResearchPassport(report, receipt,{candles:bars});
      if (passport.state !== "HISTORICAL_DESCRIPTIVE")
        throw Error("RESEARCH_BLOCKED: " + passport.reason);
      return {
        name,
        costs,
        passport,
        allResults: report.results.map((r) => ({
          strategy: r.strategy,
          closedTrades: r.closedTrades,
          sumNetUsd: r.sumNetUsd,
          meanFoldReturnPct: r.meanFoldReturnPct,
          worstFoldPct: r.worstFoldPct,
          maxBarCloseDrawdownPct: r.maxDrawdownPct,
          status: r.status,
        })),
      };
    }));
    datasets.push({ symbol, fixture: path.slice(root.length), receipt, scenarios });
  }
  const evidence = {
    kind: "EXPLORATORY_RECORDED_MARKET_RESEARCH",
    strategyVersion: DONCHIAN_RESEARCH_SPEC.version,
    selection: "BTC_AND_ETH_480_HOURS_ALL_THREE_COST_PRESETS_NO_WINNER_FILTER",
    limitations: [
      "RETROSPECTIVE_DATA_NOT_POINT_IN_TIME_ARCHIVE",
      "FIRST_HALF_WARMUP_THREE_LATER_FIXED_WINDOWS",
      "NO_INDEPENDENT_OOS",
      "NO_PARAMETER_ROBUSTNESS",
      "NO_MULTIPLE_TESTING_CORRECTION",
      "FUNDING_ASSUMED",
      "BAR_CLOSE_DRAWDOWN_ONLY",
      "NO_EXECUTION_OR_PROFIT_CERTIFICATION",
    ],
    datasets,
  };
  // Preserve the original v1.0 evidence artifact; v1.1 adds source recomputation.
  const out = root + "docs/charts-release/evidence/strategy-registry-reviewed-20261111.json";
  mkdirSync(root + "docs/charts-release/evidence", { recursive: true });
  writeFileSync(out, JSON.stringify(evidence, null, 2) + "\n");
  for (const d of datasets)
    for (const s of d.scenarios)
      console.log(
        JSON.stringify({
          symbol: d.symbol,
          costs: s.name,
          ...s.passport.results,
          blockers: s.passport.blockers,
        }),
      );
  return evidence;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runRecordedResearch({ capture: process.argv.includes("--capture") }).catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
