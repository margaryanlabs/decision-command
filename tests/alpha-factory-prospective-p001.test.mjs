import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_PROSPECTIVE_P001,p001ScientificStages } from "../src/lib/alpha-factory-prospective-p001.ts";

test("P001 reference manifest was frozen after hypothesis and before labels existed",()=>{
 const p=VETO_PROSPECTIVE_P001;
 assert.equal(p.status,"POINT_IN_TIME_SOURCE_LOCKED");
 assert.equal(p.frozenCandidateRows,8);
 assert.equal(p.distinctSymbolTimeEvents,4);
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
 assert.equal(p.verifiedFutureLabelsAsOf,0);
 assert.equal(p.verifiedFutureOutcomes,null);
 assert.deepEqual(p001ScientificStages().map(s=>s.ready),[true,true,false,false]);
 assert.ok(p.evaluationSafeguards.some(x=>x.includes("NULL")));
 assert.ok(p.evaluationSafeguards.some(x=>x.includes("five minutes")));
 const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
 assert.match(page,/VETO_PROSPECTIVE_P001/);
 assert.match(page,/p001ScientificStages/);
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
