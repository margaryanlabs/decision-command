#!/usr/bin/env node
/**
 * ONE-OFF, ISOLATED security remediation probe for Render preview.
 * Copies manifests into a temporary directory, runs npm audit fix on those
 * copies only, and prints the resulting exact lockfile changes. Nothing is
 * installed/deployed from the proposed lock and the repository is untouched.
 */
import { mkdtempSync, copyFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

const original = resolve(import.meta.dirname, "../");
const dir = mkdtempSync(join(tmpdir(), "veto-lock-probe-"));
try {
  for (const file of ["package.json", "package-lock.json"]) {
    copyFileSync(join(original, file), join(dir, file));
  }
  const before = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  // One-time isolated Vite 8 security patch: test against npm-generated
  // exact lock metadata; never update the checked-in manifest here.
  const command = spawnSync("npm",
    ["install", "vite@8.3.5", "--save-dev", "--save-exact",
      "--package-lock-only", "--ignore-scripts", "--no-fund",
      "--no-progress", "--fetch-retries=1", "--fetch-timeout=25000"],
    { cwd: dir, encoding: "utf8", timeout: 120_000, maxBuffer: 2_000_000 });
  console.log("@@VETO_FIX_STATUS " + JSON.stringify({
    status: command.status,
    error: command.error?.message,
    stderr: command.stderr?.slice(-1500),
    stdout: command.stdout?.slice(-1800),
  }));
  const after = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
  const changed = [];
  const oldPackages = before.packages ?? {};
  const newPackages = after.packages ?? {};
  for (const key of new Set([...Object.keys(oldPackages), ...Object.keys(newPackages)])) {
    const was = oldPackages[key], now = newPackages[key];
    if (JSON.stringify(was) === JSON.stringify(now)) continue;
    changed.push({ key, after: now ?? null });
  }
  // Metadata used to detect accidental changes to exact root dependencies.
  const packageAfter = readFileSync(join(dir, "package.json"), "utf8");
  const packageBefore = readFileSync(join(original, "package.json"), "utf8");
  console.log("@@VETO_FIX_SUMMARY " + JSON.stringify({
    changedCount: changed.length,
    packageChanged: packageAfter !== packageBefore,
    packageDiff: {
      oldVite: JSON.parse(packageBefore).devDependencies?.vite,
      newVite: JSON.parse(packageAfter).devDependencies?.vite,
      otherDirectChanges: Object.keys({
        ...JSON.parse(packageBefore).dependencies,
        ...JSON.parse(packageAfter).dependencies,
      }).filter(k => JSON.parse(packageBefore).dependencies?.[k] !==
        JSON.parse(packageAfter).dependencies?.[k]),
    },
    oldPackageCount: Object.keys(oldPackages).length,
    newPackageCount: Object.keys(newPackages).length,
  }));
  const data = JSON.stringify(changed);
  // Use chunks to keep individual Render log lines under truncation limits.
  const chunkSize = 2600;
  for (let i = 0; i < data.length; i += chunkSize)
    console.log("@@VETO_FIX_CHUNK " +
      JSON.stringify({ index: i / chunkSize, value: data.slice(i, i + chunkSize) }));
  console.log("@@VETO_FIX_END");
} catch (error) {
  console.log("@@VETO_FIX_ERROR " + String(error));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
