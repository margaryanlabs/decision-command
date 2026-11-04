#!/usr/bin/env node
/**
 * Independent VETO Charts supply-chain release gate.
 *
 * npm ci reporting a vulnerability count is NOT a security sign-off.
 * Preview mode reports findings and allows isolated review deployments;
 * --strict must fail closed if audit is unavailable, invalid or contains
 * high/critical issues. No auto-fix or dependency lockfile mutation.
 *
 * Scope: npm package advisories in the exact installed lockfile. This is
 * not a SAST, penetration test, CSP review or proof of API-source integrity.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const BLOCKING_SEVERITIES = new Set(["critical", "high"]);

export function readAuditReport(stdout) {
  if (typeof stdout !== "string") return null;
  let value;
  try {
    value = JSON.parse(stdout);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" ||
    !value.vulnerabilities || typeof value.vulnerabilities !== "object" ||
    !value.metadata?.vulnerabilities ||
    typeof value.metadata.vulnerabilities !== "object" ||
    value.error) return null;
  const findings = [];
  for (const [name, report] of Object.entries(value.vulnerabilities)) {
    if (!report || typeof report !== "object") return null;
    if (!["info", "low", "moderate", "high", "critical"].includes(report.severity))
      return null;
    findings.push({
      package: name,
      severity: report.severity,
      direct: report.isDirect === true,
      fix: report.fixAvailable === false ? "unavailable" :
        report.fixAvailable === true ? "available" : "requires-review",
    });
  }
  findings.sort((a, b) =>
    (Number(BLOCKING_SEVERITIES.has(b.severity)) -
      Number(BLOCKING_SEVERITIES.has(a.severity))) ||
    a.package.localeCompare(b.package));
  const counts = value.metadata.vulnerabilities;
  const total = ["info","low","moderate","high","critical"]
    .reduce((sum, level) => sum + (Number(counts[level]) || 0), 0);
  if (total !== findings.length) return null;
  return { findings, total, blocking: findings.filter((f) =>
    BLOCKING_SEVERITIES.has(f.severity)) };
}

export function summarizeAuditResults(scopes) {
  const failed = scopes.filter((s) => s.report == null);
  const blockers = scopes.filter((s) => s.report?.blocking.length);
  return {
    status: failed.length ? "AUDIT_UNAVAILABLE" :
      blockers.length ? "BLOCKED_BY_ADVISORIES" : "PASS",
    scopes: scopes.map(({ name, report }) => ({
      name,
      audited: report != null,
      total: report?.total ?? null,
      blocking: report?.blocking.length ?? null,
      blockers: report?.blocking.map((f) => ({
        package: f.package, severity: f.severity, fix: f.fix,
      })) ?? [],
    })),
  };
}

function npmAudit(omitDev) {
  const args = ["audit", "--json", "--audit-level=high"];
  if (omitDev) args.push("--omit=dev");
  // Exit 1 may indicate discovered advisories, not failure to parse the
  // report; malformed/absent audit JSON always fails production closed.
  const process = spawnSync("npm", args, {
    encoding: "utf8",
    timeout: 90_000,
    maxBuffer: 16 * 1024 * 1024,
    env: process.env,
  });
  return {
    name: omitDev ? "runtime-dependencies" : "all-installed-dependencies",
    report: process.error ? null : readAuditReport(process.stdout),
    error: process.error?.code ?? (process.status == null ? "npm audit did not finish" : null),
  };
}

function main() {
  const strict = process.argv.includes("--strict");
  const report = summarizeAuditResults([npmAudit(false), npmAudit(true)]);
  console.log("VETO Charts dependency security audit (npm registry / installed lockfile):");
  for (const scope of report.scopes) {
    console.log(`  ${scope.name}: ${scope.audited
      ? `${scope.total} advisories; ${scope.blocking} HIGH/CRITICAL`
      : "UNAVAILABLE — cannot certify"}`);
    for (const finding of scope.blockers) {
      console.log(`    [${finding.severity.toUpperCase()}] ${finding.package}; fix: ${finding.fix}`);
    }
  }
  const verdict = report.status === "PASS" ? "PASS" :
    "NOT CLEARED FOR PRODUCTION — " + report.status;
  console.log("  verdict:", verdict);
  if (strict && report.status !== "PASS") {
    console.error("VETO Charts production dependency gate blocked. Review advisories before release.");
    process.exitCode = 1;
  }
  if (!strict && report.status !== "PASS") {
    console.warn("Preview-only build may continue; security blockers are NOT waived.");
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main();
}
