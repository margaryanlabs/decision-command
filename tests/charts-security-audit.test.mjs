import assert from "node:assert/strict";
import test from "node:test";
import {
  readAuditReport,
  summarizeAuditResults,
  currentLockVersions,
} from "../scripts/charts-security-audit.mjs";

const report = (vulnerabilities) => {
  const list = Object.entries(vulnerabilities);
  const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0 };
  for (const [, finding] of list) counts[finding.severity]++;
  return JSON.stringify({
    auditReportVersion: 2,
    vulnerabilities,
    metadata: { vulnerabilities: { ...counts, total: list.length } },
  });
};

test("dependency security audit identifies release blockers with actual packages", () => {
  const json = report({
    "build-runtime": {
      severity: "high", isDirect: false, fixAvailable: false,
    },
    "optional-bundler": {
      severity: "critical", isDirect: true, fixAvailable: {
        name: "optional-bundler", version: "9.0.0", isSemVerMajor: true,
      },
    },
    "ui-kit": {
      severity: "moderate", isDirect: true, fixAvailable: true,
    },
  });
  const result = readAuditReport(json);
  assert.ok(result);
  assert.equal(result.total, 3);
  assert.deepEqual(result.blocking.map((x) => x.package).sort(),
    ["build-runtime", "optional-bundler"]);
  assert.equal(result.findings.find((x) => x.package === "ui-kit")?.fix, "compatible-update");
  assert.equal(result.findings.find((x) => x.package === "build-runtime")?.fix, "unavailable");
  assert.equal(result.findings.find((x) => x.package === "optional-bundler")?.fix,
    "manual-review-to-9.0.0");
  const status = summarizeAuditResults([
    { name: "all", report: result },
    { name: "runtime", report: readAuditReport(report({})) },
  ]);
  assert.equal(status.status, "BLOCKED_BY_ADVISORIES");
  assert.equal(status.scopes[0].blocking, 2);
  assert.equal(status.scopes[1].blocking, 0);
});

test("release security gate fails closed if npm audit is unavailable or malformed", () => {
  assert.equal(readAuditReport(""), null);
  assert.equal(readAuditReport("{ not json }"), null);
  assert.equal(readAuditReport(JSON.stringify({ error: { code: "ENOAUDIT" } })), null);
  assert.equal(readAuditReport(JSON.stringify({ vulnerabilities: {} })), null);
  assert.equal(readAuditReport(JSON.stringify({
    vulnerabilities: { suspicious: { severity: "unknown" } },
    metadata: { vulnerabilities: { total: 1 } },
  })), null);
  assert.equal(readAuditReport(JSON.stringify({
    vulnerabilities: { suspicious: { severity: "critical" } },
    metadata: { vulnerabilities: { critical: 2, total: 2 } },
  })), null);
  const fail = summarizeAuditResults([
    { name: "all", report: readAuditReport(report({})) },
    { name: "runtime", report: null },
  ]);
  assert.equal(fail.status, "AUDIT_UNAVAILABLE");
  assert.equal(fail.scopes[1].audited, false);
  assert.equal(summarizeAuditResults([
    { name: "all", report: readAuditReport(report({})) },
    { name: "runtime", report: readAuditReport(report({})) },
  ]).status, "PASS");
});

test("security audit maps advisories to exact lockfile copies without mutating dependency pins", () => {
  const lock = {
    packages: {
      "node_modules/source-map-js": { version: "1.2.1" },
      "node_modules/a/node_modules/source-map-js": { version: "1.2.0" },
      "node_modules/vite": { version: "8.1.5" },
      "node_modules/not-source-map-js": { version: "1.0.0" },
    },
  };
  assert.deepEqual(currentLockVersions(lock, "source-map-js"), [
    { location: "node_modules/a/node_modules/source-map-js", version: "1.2.0" },
    { location: "node_modules/source-map-js", version: "1.2.1" },
  ]);
  assert.deepEqual(currentLockVersions(lock, "vite"), [
    { location: "node_modules/vite", version: "8.1.5" },
  ]);
  assert.deepEqual(currentLockVersions(lock, "missing"), []);
  assert.deepEqual(currentLockVersions(null, "vite"), []);
  assert.equal(lock.packages["node_modules/vite"].version, "8.1.5",
    "audit must never silently modify package-lock or upgrade packages");
});
