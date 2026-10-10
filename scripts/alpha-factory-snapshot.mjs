/**
 * Alpha Factory one-shot scientific snapshot worker.
 *
 * Read-only Kraken public OHLC; no credentials, database access, trading,
 * promotion or long-running daemon. Safe to run from workflow_dispatch/cron.
 *
 * Run: node --experimental-strip-types scripts/alpha-factory-snapshot.mjs
 */
import { createHash } from "node:crypto";
import { mkdir, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";
import { validateKrakenSnapshot, buildReadOnlySnapshot } from "../src/lib/alpha-factory-automation.ts";
import { evaluateParameterGrid } from "../src/lib/alpha-factory-evolution.ts";

const API = "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60";
const limit = 1_200_000;
const output = resolve(process.env.ALPHA_FACTORY_OUTPUT_DIR || ".alpha-factory-output");

function stableJson(value) {
  return JSON.stringify(value, null, 2) + "\n";
}
async function put(name, value) {
  const tmp = resolve(output, "." + name + ".tmp");
  const dst = resolve(output, name);
  await writeFile(tmp, value, { encoding: "utf8", mode: 0o600, flag: "w" });
  await rename(tmp, dst);
}

export function snapshotMarkdown(report) {
  const rows = [...report.experiment.strategies]
    .sort((a, b) => b.validationReturnPct - a.validationReturnPct)
    .map((s) => "| " + s.spec.id + " | " + s.spec.family +
      " | " + s.validationReturnPct.toFixed(2) + "% | " +
      s.maxDrawdownPct.toFixed(2) + "% | " + s.entries + " | " +
      (s.meanAbsolutePeerCorrelation?.toFixed(2) ?? "n/a") + " |");
  return [
    "# Alpha Factory — observed research snapshot",
    "",
    "> **EXPLORATORY, RESEARCH-ONLY. NOT PAPER TRADING, NOT VALIDATED ALPHA.**",
    "> This monthly/daily snapshot is not a track record and never authorizes orders.",
    "",
    "Dataset: " + report.dataSource + " · " + report.dataProvenance.candles + " complete hourly bars",
    "Observed at: " + report.dataProvenance.observedAt,
    "Range: " + report.dataProvenance.firstCandle + " to " + report.dataProvenance.lastClosedAt,
    "SHA256: \`" + report.dataProvenance.datasetSha256 + "\`",
    "Validation bars: " + report.experiment.validationBars + " · Sealed holdout bars: " + report.experiment.sealedHoldoutBars,
    "",
    "| Pre-registered model | Family | Validation return (hypothetical) | Max DD | Entries | Abs. peer correlation |",
    "|:--|:--|--:|--:|--:|--:|",
    ...rows,
    "",
    "## Cost sensitivity",
    "",
    "| Turnover fee bps | Best model in validation | Mean across candidates |",
    "|--:|--:|--:|",
    ...report.sensitivity.map((s) => "| " + s.scenarioCostBps + " | " +
      s.topValidationReturnPct.toFixed(2) + "% | " + s.meanValidationReturnPct.toFixed(2) + "% |"),
    "",
    "## Bounded 156-model development screening",
    "",
    "Fixed parameter variants: " + (report.evolution?.candidateCount ?? 0),
    "Locked development shortlist: " + (report.evolution?.selectedCount ?? 0),
    "Final holdout: " + (report.evolution?.holdoutUse ?? "UNAVAILABLE"),
    "",
    "| Candidate | Development historical return | Validation historical return |",
    "|:--|--:|--:|",
    ...(report.evolution?.shortlisted ?? []).map((x) => "| " + x.spec.id + " | " +
      x.developmentReturnPct.toFixed(2) + "% | " + x.validationReturnPct.toFixed(2) + "% |"),
    "",
    "The shortlist is exploratory, retrospectively selected and not independently confirmed.",
    "",
    "## Limitations",
    ...report.editorial.limitations.map((s) => "- " + s),
    "",
    "## Required for next stage",
    ...report.editorial.nextActions.map((s) => "- " + s),
    "",
    "No profitable trading claim, no independent confirmation, no live portfolio or monthly P&L.",
    "",
  ].join("\n");
}
async function run() {
  const headers = { "accept": "application/json", "user-agent": "VETO-Alpha-Factory-Research/0.1" };
  const response = await fetch(API, { method: "GET", headers, signal: AbortSignal.timeout(16_000),
    redirect: "error", cache: "no-store" });
  if (!response.ok) throw new Error("Public market-data HTTP status " + response.status);
  const body = await response.text();
  if (body.length > limit) throw new Error("Market-data payload over configured maximum");
  const receivedAt = Date.now();
  const payload = JSON.parse(body);
  const intake = validateKrakenSnapshot(payload, receivedAt);
  const canonicalData = stableJson(intake.candles);
  const checksum = createHash("sha256").update(canonicalData).digest("hex");
  const research = buildReadOnlySnapshot(intake, checksum, receivedAt);
  const evolution = evaluateParameterGrid(intake.candles, 9);
  const report = { ...research, evolution };

  await mkdir(output, { recursive: true, mode: 0o700 });
  // Research-only artifact: no trading credentials; source sample is private
  // to internal CI artifacts, never committed or sent to a public endpoint.
  await put("complete-bars.json", canonicalData);
  await put("research-report.json", stableJson(report));
  await put("research-snapshot.md", snapshotMarkdown(report));
  console.log(JSON.stringify({
    status: "RESEARCH_ONLY",
    dataset: research.dataSource,
    bars: intake.closedBars,
    observationTime: research.dataProvenance.observedAt,
    snapshotSha256: checksum,
    candidates: research.experiment.strategies.length,
    gridCandidates: evolution.candidateCount,
    selectedForValidation: evolution.selectedCount,
    sealedHoldoutStatus: evolution.holdoutUse,
    output,
    tradingEnabled: false,
  }));
}
run().catch((err) => {
  // Do not emit a report with fallback/demo data if an actual market fetch fails.
  console.error("ALPHA_FACTORY_FAIL_CLOSED:", err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
