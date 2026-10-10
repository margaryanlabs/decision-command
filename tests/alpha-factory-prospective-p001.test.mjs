import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_PROSPECTIVE_P001,p001ScientificStages,p001CounterfactualBars } from "../src/lib/alpha-factory-prospective-p001.ts";

test("P001 reference manifest was frozen after hypothesis and before labels existed",()=>{
 const p=VETO_PROSPECTIVE_P001;
 assert.equal(p.status,"FORWARD_OUTCOME_RECORDED_TINY_NEGATIVE_PILOT");
 assert.equal(p.frozenCandidateRows,8);
 assert.equal(p.distinctSymbolTimeEvents,4);
 assert.equal(p.distinctSymbols,4);
 assert.equal(p.eventTimeSpanSeconds,1.81);
 assert.equal(p.statisticallyIndependentMarketEpisodes,false);
 assert.equal(p.frozenCandidateRows,p.distinctSymbolTimeEvents*2);
 assert.equal(p.forwardOutcomeKnownAtCapture,false);
 assert.equal(p.sourceRowsUnresolvedAtCapture,p.frozenCandidateRows);
 assert.equal(p.minimumFollowupSeconds,300);
 assert.equal(p.priorIndependentlyAttestedTraining,false);
 assert.ok(Date.parse(p.hypothesisPrecommit)<Date.parse(p.exactSourceCapture));
 assert.ok(Date.parse(p.exactSourceCapture)<Date.parse(p.outcomeStatusAsOf));
 assert.match(p.snapshotManifestSha256,/^[a-f0-9]{64}$/);
 assert.match(p.priorHypothesisReceiptHash,/^[a-f0-9]{64}$/);
 assert.match(p.frozenSourceReceiptHash,/^[a-f0-9]{64}$/);
 assert.match(p.statusAuthority,/NO_EXECUTION_NO_MODEL_PROMOTION/);
});

test("No futures or alpha are fabricated before observed outcomes mature",()=>{
 const p=VETO_PROSPECTIVE_P001;
 assert.equal(p.verifiedFutureLabelsAsOf,8);
 assert.equal(p.verifiedFutureOutcomes.maturedSourceRecords,8);
 assert.equal(p.verifiedFutureOutcomes.distinctEvents,4);
 assert.equal(p.verifiedFutureOutcomes.selectedDirection.short,4);
 assert.equal(p.verifiedFutureOutcomes.selectedDirection.long,0);
 assert.equal(p.verifiedFutureOutcomes.positiveModelledEventOutcomes,0);
 assert.equal(p.verifiedFutureOutcomes.bothForecastsAvailableEvents,4);
 assert.ok(p.verifiedFutureOutcomes.modelledSelectedNetBps<0);
 assert.ok(p.verifiedFutureOutcomes.modelledFixedLongNetBps>0);
 assert.equal(p.verifiedFutureOutcomes.modelledSelectedNetBps,
   p.verifiedFutureOutcomes.modelledFixedShortNetBps);
 assert.equal(p.verifiedFutureOutcomes.scientificStatus,"TINY_PILOT_NOT_SIGNIFICANT");
 assert.match(p.verifiedFutureOutcomes.outcomeReceiptSha256,/^[a-f0-9]{64}$/);
 assert.deepEqual(p001ScientificStages().map(s=>s.ready),[true,true,true,true]);
 assert.equal(p001CounterfactualBars().length,3);
 assert.ok(p001CounterfactualBars().every(x=>x.magnitude>=0&&x.magnitude<=1));

 assert.ok(p.evaluationSafeguards.some(x=>x.includes("NULL")));
 assert.ok(p.evaluationSafeguards.some(x=>x.includes("five minutes")));
 const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
 assert.match(page,/VETO_PROSPECTIVE_P001/);
 assert.match(page,/p001ScientificStages/);
 assert.match(page,/p001CounterfactualBars/);
 assert.match(page,/reconciled the same original four|только с исходными четырьмя/i);
 assert.match(page,/training cache is not independently attested|обучающие снимки/);
});

test("Prospective source-lock and future evaluator queries never rewrite trade policy",()=>{
 const snapshot=readFileSync("research/alpha-factory/AF-P001-lock-unresolved.sql","utf8");
 const evaluation=readFileSync("research/alpha-factory/AF-P001-evaluate-matured.sql","utf8");
 assert.match(snapshot,/forward_return_bps is null and resolved_at is null/);
 assert.match(snapshot,/limit 4/);
 assert.match(snapshot,/where m.n=8 and m.n_events=4/);
 assert.match(snapshot,/alpha-factory.prospective-p001/);
 assert.match(evaluation,/minimum_maturity_seconds/);
 assert.match(evaluation,/matched_unchanged_rows/);
 assert.match(evaluation,/minimum|300 seconds/);
 assert.match(evaluation,/modelled_metrics_if_mature/);
 assert.doesNotMatch(evaluation,/\b(insert into|delete from|drop table|update veto\.|truncate table)\b/i);
 assert.doesNotMatch(snapshot,/\b(delete from|drop table|update veto\.|truncate table)\b/i);
});
