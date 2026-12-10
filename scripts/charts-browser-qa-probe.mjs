#!/usr/bin/env node
/**
 * Isolated VETO Charts Chromium QA probe for the static review build.
 * The latest previous verified static artifact remains live if this probe
 * fails. This one-time probe reports its status without weakening the
 * mandatory browser gate in qa:charts:production.
 *
 * This does NOT imply physical Android QA or production certification.
 */
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function call(label, cmd, args, limit) {
  const start = Date.now();
  const run = spawnSync(cmd, args, {
    cwd: root,
    encoding: "utf8",
    timeout: limit,
    maxBuffer: 4_000_000,
    env: { ...process.env, CI: "1", PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: "0" },
  });
  const outputs = [run.stdout ?? "", run.stderr ?? ""].join("\n");
  const maxTail = 4200;
  const record = {
    status: run.status, error: run.error?.message ?? null,
    elapsedSeconds: Math.round((Date.now() - start) / 1000),
    // Node assertion errors may include the entire rendered page. Preserve the
    // first error and source location as well as the tail, without flooding logs.
    outputHead: outputs.slice(0, 1800),
    failureFrame: outputs.split(/\r?\n/).find(line=>/\bat .*\.mjs:\d+:\d+/.test(line))?.trim().slice(0, 300) ?? null,
    outputTail: outputs.slice(-maxTail),
  };
  console.log("@@CHARTS_BROWSER_" + label + " " + JSON.stringify(record));
  return { success: run.status === 0, record };
}
const installed = call("INSTALL",
  process.execPath, ["node_modules/playwright/cli.js", "install", "chromium"],
  160_000);
const test = installed.success
  ? call("TEST", process.execPath, ["tests/veto-charts-v109-release-browser.mjs"], 420_000)
  : null;
const missingLibrary = /error while loading shared libraries|libnspr4[.]so|libnss3[.]so|libatk-1[.]0/i
  .test([test?.record.outputHead,test?.record.outputTail].filter(Boolean).join("\n"));
const verdict = !installed.success ? "UNAVAILABLE"
  : test?.success ? "PASS" : missingLibrary ? "UNAVAILABLE" : "FAIL";
const reason = !installed.success ? "CHROMIUM_INSTALL_FAILED"
  : missingLibrary ? "CHROMIUM_SYSTEM_LIBRARY_MISSING"
    : test?.success ? null : "BROWSER_TEST_FAILED";
console.log("@@CHARTS_BROWSER_VERDICT " + verdict);
if (reason) console.log("@@CHARTS_BROWSER_REASON " + reason);

// Vercel READY means the preview bundle was built, NOT that it passed the
// production browser gate. Publish this exact-commit receipt alongside the
// static preview so a later deployment can be audited without guessing from
// its HTTP status. This non-blocking probe must never say production READY.
const report = {
  schemaVersion: 1,
  artifact: "veto-charts-review",
  sourceSha: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? (() => {
    const git=spawnSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8",timeout:5000});
    const sha=git.status===0?git.stdout.trim():"";
    return /^[0-9a-f]{40}$/.test(sha)?sha:null;
  })(),
  builtAt: new Date().toISOString(),
  buildStage: "STATIC_PREVIEW_BUILT",
  browserProbe: { verdict, reason, scope: "V109_RELEASE_CHROMIUM_SMOKE" },
  productionQa: "NOT_CERTIFIED",
  // The mandatory qa:charts:production command remains the release gate.
  qaCommand: "npm run qa:charts:production",
};
const destination = new URL("../dist/charts-review/qa-status.json", import.meta.url);
await mkdir(new URL("../dist/charts-review/", import.meta.url), { recursive: true });
await writeFile(destination, JSON.stringify(report, null, 2) + "\n", "utf8");
console.log("@@CHARTS_QA_RECEIPT " + JSON.stringify(report));

// Render must not publish a fresh RC if Chromium fails or cannot run.
// The previous LIVE deploy remains intact; an explicit new deploy is needed
// after repair. The broader production QA suite is still NOT_CERTIFIED.
if (verdict !== "PASS") {
  console.error("@@CHARTS_BROWSER_GATE BLOCKED: " + (reason ?? verdict));
  process.exitCode = 1;
} else {
  console.log("@@CHARTS_BROWSER_GATE PASS");
}
