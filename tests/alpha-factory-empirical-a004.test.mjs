import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_EMPIRICAL_A004, a004ForecastStatusBars, a004PostHocStabilityBars } from "../src/lib/alpha-factory-empirical-a004.ts";

test("A004 protocol separates candidate proposals from unique event-time pairs and missing forecasts",()=>{
  const a=VETO_EMPIRICAL_A004,f=a.forecast;
  assert.equal(a.researchStatus,"HISTORICAL_UNVALIDATED_FORECAST_DIAGNOSTIC");
  assert.equal(a.sourceTruncated,false);
  assert.equal(a.replayRows,2152);
  assert.equal(a.uniqueSymbolEvents,1076);
  assert.equal(a.replayRows,2*a.uniqueSymbolEvents);
  assert.equal(a.candidateDirections.long+a.candidateDirections.short,a.replayRows);
  assert.equal(a.decisionRows.wait+a.decisionRows.veto+a.decisionRows.enter,a.replayRows);
  assert.equal(f.available+f.unavailable,a.replayRows);
  assert.equal(f.reportedAvailableButResolved,966);
  assert.equal(f.grossForecastBelowCurrentCodeHurdle,f.reportedAvailableButResolved);
  assert.equal(f.grossForecastAboveOrEqualCurrentCodeHurdle,0);
  assert.equal(f.sourceReasonNoHistory,f.unavailable);
  assert.ok(f.meanPredictedDirectionalBps<0);
  assert.ok(f.meanModelledDirectionalNetBps<0);
  assert.ok(Date.parse(a.observedRangeUTC[1])<Date.parse(a.preregisteredUTC));
  assert.ok(a.integrity.findingHash.match(/^[0-9a-f]{64}$/));
  assert.ok(a.integrity.reviewHash.match(/^[0-9a-f]{64}$/));
  assert.equal(a004ForecastStatusBars().length,4);
  assert.ok(a004ForecastStatusBars().every(x=>x.n>=0&&x.fraction>=0&&x.fraction<=1));
});

test("post-hoc illustrative gains cannot be described as independent alpha or trades",()=>{
  const a=VETO_EMPIRICAL_A004,p=a.pairedSecondary;
  assert.equal(p.pairedEventsWithResolvedBothSides,616);
  assert.equal(p.choseLong+p.choseShort+p.tiePairs,p.pairedEventsWithResolvedBothSides);
  assert.equal(p.modelledPositiveOutcomes,287);
  assert.equal(p.trainingArtifactAttestedPointInTime,false);
  assert.equal(p.baselineBeatsChosen,true);
  assert.ok(p.fixedShortMeanNetBps>p.hypotheticalChosenMeanNetBps);
  assert.equal(p.windows.reduce((n,x)=>n+x.count,0),p.pairedEventsWithResolvedBothSides);
  assert.ok(p.windows.some(x=>x.modelledNetBps<0));
  assert.ok(p.windows.some(x=>x.modelledNetBps>0));
  assert.ok(a004PostHocStabilityBars().every(x=>x.fraction>=0&&x.fraction<=1));
  assert.ok(a.warnings.some(x=>x.includes("not alpha")));
  const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(page,/VETO_EMPIRICAL_A004/);
  assert.match(page,/a004ForecastStatusBars/);
  assert.match(page,/a004PostHocStabilityBars/);
  assert.match(page,/underperformed that simple comparator|хуже простой базы сравнения/);
  assert.match(page,/exact code's gross forecast hurdle|точная формула допуска/);
});

test("primary and posthoc SQL are fixed read-only with both event and creation cutoff",()=>{
  for(const [file,n] of [
    ["research/alpha-factory/AF-A004-forecast-edge-quality.sql",12001],
    ["research/alpha-factory/AF-A004-paired-forecast-check.sql",12000],
  ]){
    const c=readFileSync(file,"utf8");
    assert.match(c,/veto.admission_replay_snapshots/);
    assert.ok(c.includes("limit "+n));
    assert.match(c,/event_ts >= '2026-10-10T17:35:00Z'/);
    assert.match(c,/created_at < '2026-10-10T17:55:00Z'/);
    assert.doesNotMatch(c,/\b(insert into|update veto\.|delete from|drop table|truncate table)\b/i);
  }
});
