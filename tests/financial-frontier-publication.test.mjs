import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import {
  FRONTIER_PUBLICATION,
  frontierAllInconclusive,
  frontierBrierDeltaLabel,
  frontierIntervalIncludesZero,
} from "../src/data/research-frontier.ts";

const source = (path) => readFileSync(resolve(process.cwd(), path), "utf8");

test("Financial Frontier publication is explicitly dated and exploratory, never trading authority", () => {
  assert.equal(FRONTIER_PUBLICATION.publishedOn, "2026-10-10");
  assert.equal(FRONTIER_PUBLICATION.evidenceAuthority, "RESEARCH_ONLY");
  assert.equal(FRONTIER_PUBLICATION.productionAdmission, "BLOCKED");
  assert.equal(FRONTIER_PUBLICATION.discoveredPrinciples, 0);
  assert.equal(FRONTIER_PUBLICATION.persistentAutonomousResearch, false);
  assert.equal(FRONTIER_PUBLICATION.liveDataFeedOnThisPage, false);
  assert.match(FRONTIER_PUBLICATION.sourceType, /taker/i);
  assert.equal(FRONTIER_PUBLICATION.observations.length, 3);
  assert.ok(frontierAllInconclusive());
});

test("Every reported asset retains a zero-crossing descriptive uncertainty interval", () => {
  assert.deepEqual(FRONTIER_PUBLICATION.observations.map((o) => o.symbol),
    ["BTCUSDT", "ETHUSDT", "SOLUSDT"]);
  const expected = {
    BTCUSDT: [0.105863, 0.108156, 0.002294],
    ETHUSDT: [0.108675, 0.107540, -0.001135],
    SOLUSDT: [0.092744, 0.092561, -0.000184],
  };
  for (const result of FRONTIER_PUBLICATION.observations) {
    assert.deepEqual([result.baselineBrier, result.extendedBrier, result.delta], expected[result.symbol]);
    assert.ok(frontierIntervalIncludesZero(result.descriptiveCi), result.symbol);
    assert.equal(result.testObservations, 193);
    assert.notEqual(frontierBrierDeltaLabel(result.delta), "0.000000");
  }
  assert.ok(frontierIntervalIncludesZero(FRONTIER_PUBLICATION.priorPilot.descriptiveCi));
});

test("Public VETO site and authenticated research workspace both link to a real public route", () => {
  const page = source("src/routes/research.tsx");
  assert.match(page, /createFileRoute\("\/research"\)/);
  assert.match(page, /<PublicNav\s*\/>/);
  assert.match(page, /EXPLORATORY/);
  assert.match(page, /RESEARCH ONLY/);
  assert.match(page, /verified discoveries/i);
  assert.match(page, /intervalIncludesZero/);
  assert.match(page, /FINANCIAL FRONTIER/);
  assert.doesNotMatch(page, /\bprofit guaranteed\b/i);

  const nav = source("src/components/public/public-nav.tsx");
  const landing = source("src/routes/index.tsx");
  const shellResearch = source("src/routes/_shell.intelligence.tsx");
  assert.ok(nav.match(/to="\/research"/g)?.length >= 2, "desktop/mobile links");
  assert.match(landing, /to="\/research"/);
  assert.match(shellResearch, /to:\s*"\/research"/);
});

test("A real dated public research method note exists and warns raw P04 CSV is not archived", () => {
  const report = source("public/research/financial-frontier-report-2026-10-10.md");
  assert.match(report, /NOT INDEPENDENTLY REPLICATED/);
  assert.match(report, /not archived/i);
  assert.match(report, /\+0\.002294/);
  assert.match(report, /−0\.001135/);
  assert.match(report, /−0\.000184/);
  assert.match(report, /not investment advice/i);
});
