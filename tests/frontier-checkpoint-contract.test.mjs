import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const file = (name) => readFileSync(resolve(process.cwd(), name), "utf8");

test("research worker is bounded, read-only, and restores before sampling", () => {
  const workflow = file(".github/workflows/financial-frontier-daily-worker.yml");
  assert.match(workflow, /actions: read/);
  assert.match(workflow, /contents: read/);
  assert.doesNotMatch(workflow, /contents: write/);
  assert.match(workflow, /timeout-minutes: 12/);
  assert.match(workflow, /retention-days: 14/);
  assert.match(workflow, /if: github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /name: financial-frontier-checkpoint/);
  assert.ok(workflow.indexOf("Restore latest bounded research checkpoint") <
            workflow.indexOf("Run bounded READ-ONLY scientific batch"));
  assert.ok(workflow.indexOf("Run bounded READ-ONLY scientific batch") <
            workflow.indexOf("Prepare private research checkpoint"));
  assert.ok(workflow.indexOf("Prepare private research checkpoint") <
            workflow.indexOf("Retain restricted checkpoint"));
});

test("private scientific backup has WAL-safe consistent recovery and no overwrite", () => {
  const checkpoint = file("research/financial_frontier_lab/checkpoint.py");
  assert.match(checkpoint, /source\.backup\(target\)/);
  assert.match(checkpoint, /PRAGMA quick_check/);
  assert.match(checkpoint, /os\.rename\(staging, home\)/);
  assert.match(checkpoint, /Refuse checkpoint restore over any existing research home/);
  assert.match(checkpoint, /Research evidence checksum mismatch/);
  assert.match(checkpoint, /agent-reviews\//);
  assert.match(checkpoint, /MAX_ARCHIVE_BYTES = 35_000_000/);
  assert.doesNotMatch(checkpoint, /extractall\(/);
});

test("GitHub artifact selection binds to reviewed main workflow and blocks silent history loss", () => {
  const script = file("scripts/financial-frontier-restore-checkpoint.sh");
  assert.match(script, /head_branch.*main/);
  assert.match(script, /head_repository_id/);
  assert.match(script, /workflow_run/);
  assert.match(script, /financial-frontier-daily-worker\.yml/);
  assert.match(script, /no eligible valid checkpoint|No eligible|prior research workflow/);
  assert.match(script, /checkpoint-restore/);
  assert.match(script, /REFUSED:/);
  assert.doesNotMatch(script, /^\\s*unzip\\s+-p\\b/m);
});

test("public Financial Frontier ledger remains editorial with no fabricated private data", () => {
  const publicJson = JSON.parse(file("public/research/frontier-ledger-v1.json"));
  assert.equal(publicJson.verifiedDiscoveries, 0);
  assert.equal(publicJson.tradeAuthority, "BLOCKED");
  assert.equal(publicJson.memorySummary, null);
  assert.deepEqual(publicJson.workerRuns, []);
  assert.deepEqual(publicJson.missions, []);
  assert.equal(publicJson.publicationMode, "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO");
});
