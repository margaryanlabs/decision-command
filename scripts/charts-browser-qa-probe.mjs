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
  console.log("@@CHARTS_BROWSER_" + label + " " + JSON.stringify({
    status: run.status,
    error: run.error?.message ?? null,
    elapsedSeconds: Math.round((Date.now() - start) / 1000),
    outputTail: outputs.slice(-maxTail),
  }));
  return run.status === 0;
}
const installed = call("INSTALL",
  process.execPath, ["node_modules/playwright/cli.js", "install", "chromium"],
  160_000);
if (installed) {
  const success = call("TEST",
    process.execPath, ["tests/veto-charts-v11-browser.mjs"], 150_000);
  console.log("@@CHARTS_BROWSER_VERDICT " + (success ? "PASS" : "FAIL"));
} else {
  console.log("@@CHARTS_BROWSER_VERDICT UNAVAILABLE");
}
