import assert from "node:assert/strict";
import test from "node:test";
import { syntheticCandles, scoreResearchWindow, nextReferenceExposure } from "../src/lib/alpha-factory.ts";
import { evaluateParameterGrid, PARAMETER_GRID } from "../src/lib/alpha-factory-evolution.ts";
import { parseLocalJournal, registerReferenceForecast, reconcileObservedMarket } from "../src/lib/alpha-factory-prospective.ts";

const market = syntheticCandles();

test("156 deterministic grid variants stay in only three researched families", () => {
  assert.equal(PARAMETER_GRID.length, 156);
  assert.equal(new Set(PARAMETER_GRID.map((s) => s.id)).size, 156);
  assert.deepEqual([...new Set(PARAMETER_GRID.map((s) => s.family))].sort(),
    ["BREAKOUT", "MEAN_REVERSION", "TREND"]);
});

test("candidate shortlist is determined ONLY by development; neither validation nor sealed holdout can re-rank it", () => {
  const source = market.slice(0, 720);
  const base = evaluateParameterGrid(source, 9);
  assert.equal(base.authority, "RESEARCH_ONLY");
  assert.equal(base.candidateCount, 156);
  assert.equal(base.split.developmentEndExclusive, 432);
  assert.equal(base.split.validationEndExclusive, 576);
  assert.equal(base.split.sealedHoldoutBars, 144);
  assert.ok(base.selectedCount <= 6);
  assert.ok(base.selectedCount > 0);
  assert.ok(base.shortlisted.every((x) => x.status === "EXPLORATORY_ONLY_NO_ADMISSION"));
  const futureChanged = source.map((bar, i) => i >= 432
    ? { ...bar, open: bar.open * 5, high: bar.high * 5, low: bar.low * 5, close: bar.close * 5 }
    : { ...bar });
  const mutated = evaluateParameterGrid(futureChanged, 9);
  assert.deepEqual(base.topDevelopmentCandidates, mutated.topDevelopmentCandidates);
  assert.deepEqual(base.shortlisted.map((x) => x.spec.id), mutated.shortlisted.map((x) => x.spec.id));
  assert.deepEqual(base.shortlisted.map((x) => x.developmentRankScore), mutated.shortlisted.map((x) => x.developmentRankScore));
  assert.notDeepEqual(base.shortlisted.map((x) => x.validationReturnPct), mutated.shortlisted.map((x) => x.validationReturnPct));
  const holdoutChanged = source.map((bar, i) => i >= 576
    ? { ...bar, open: bar.open / 5, high: bar.high / 5, low: bar.low / 5, close: bar.close / 5 }
    : { ...bar });
  assert.deepEqual(evaluateParameterGrid(holdoutChanged, 9), base);
});

test("all grid research uses bounded window and scores costs conservatively", () => {
  const spec = PARAMETER_GRID[0];
  const zero = scoreResearchWindow(market, spec, 132, 432, 0);
  const high = scoreResearchWindow(market, spec, 132, 432, 25);
  assert.ok(high.returnPct <= zero.returnPct + 1e-8);
  assert.equal(zero.observations, 300);
  assert.equal(nextReferenceExposure(market.slice(0, 700), spec),
    nextReferenceExposure(market.slice(0, 700).map((b,i) =>
      i===699? {...b,close:b.close*4,high:Math.max(b.high,b.close*4)}:b), spec));
  assert.throws(() => evaluateParameterGrid(market.slice(0, 300)), /500/);
  assert.throws(() => evaluateParameterGrid(market, -1), /cost/);
});

test("prospective research records one pre-closed forecast and settles ONLY from later verified candles", () => {
  const oldBars = market.slice(0, 700);
  const latest = oldBars.at(-1);
  const issuedAt = new Date(latest.time + 3600000 + 1000).toISOString();
  const spec = PARAMETER_GRID[0];
  const hash = "f".repeat(64);
  const registered = registerReferenceForecast([], oldBars, spec, hash, issuedAt, 9);
  assert.equal(registered[0].state,"PENDING");
  assert.equal(registered[0].observation, null);
  assert.equal(registered[0].targetOpenTimeMs, latest.time + 3600000);
  assert.equal(registered[0].exposure, nextReferenceExposure(oldBars,spec));
  const premature = reconcileObservedMarket(registered, oldBars,
    new Date(latest.time + 3600000 + 2000).toISOString());
  assert.deepEqual(premature, registered);
  const observedAt = new Date(latest.time + 2 * 3600000 + 1000).toISOString();
  const matured = reconcileObservedMarket(registered, market.slice(0, 701), observedAt);
  assert.equal(matured[0].state, "OBSERVED");
  assert.equal(matured[0].observation.scienceStatus, "UNVERIFIED_LOCAL_REFERENCE_NOT_PAPER_FILL");
  assert.equal(matured[0].observation.targetClose, market[700].close);
  assert.equal(matured[0].observation.turnover, Math.abs(matured[0].exposure) * 2);
  assert.deepEqual(reconcileObservedMarket(matured, market.slice(0, 702),
    new Date(latest.time + 3 * 3600000 + 1000).toISOString()), matured);
  assert.deepEqual(parseLocalJournal(matured), matured);
  assert.throws(() => registerReferenceForecast(registered, oldBars, spec, hash, issuedAt, 9), /already recorded/);
});

test("journal rejects post-hoc forecasts, edited outcomes, changed reference price and invalid amounts", () => {
  const bars = market.slice(0,700);
  const last = bars.at(-1);
  const now = new Date(last.time + 3600000 + 1000).toISOString();
  const spec = PARAMETER_GRID[0];
  const base = registerReferenceForecast([],bars,spec,"e".repeat(64),now,9);
  assert.throws(() => registerReferenceForecast([],bars,spec,"e".repeat(64),
    new Date(last.time + 2*3600000 + 10).toISOString(),9),/stale|future/i);
  assert.throws(() => registerReferenceForecast([],bars,spec,"e".repeat(64),now,NaN),/Invalid/);
  const changed = market.slice(0,701).map((bar,i) => i===699
    ? {...bar,close:bar.close*2,high:bar.high*2,low:bar.low*2,open:bar.open*2} : bar);
  const unreconciled = reconcileObservedMarket(base, changed,
    new Date(last.time + 2*3600000 + 1000).toISOString());
  assert.deepEqual(unreconciled,base);
  const invalid = structuredClone(base);
  invalid[0].id = "hacked";
  assert.throws(() => parseLocalJournal(invalid),/invalid/);
  const invalidObservation = structuredClone(base);
  invalidObservation[0].state = "OBSERVED";
  assert.throws(() => parseLocalJournal(invalidObservation),/inconsistent/);
  assert.throws(() => parseLocalJournal([...base,...base]),/Repeated/);
});
