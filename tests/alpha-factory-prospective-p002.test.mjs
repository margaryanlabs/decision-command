import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_PROSPECTIVE_P002, p002ScheduleMarkers,p002ScientificGates } from "../src/lib/alpha-factory-prospective-p002.ts";

test("P002 frozen first slot genuinely exists and subsequent captures are NOT claimed",()=>{
 const p=VETO_PROSPECTIVE_P002;
 assert.equal(p.protocol,"alpha-factory-prospective-p002-v1");
 assert.equal(p.firstCapture.asset,"BTC");
 assert.equal(p.firstCapture.candidateRows,2);
 assert.equal(p.firstCapture.distinctEvents,1);
 assert.equal(p.firstCapture.noForwardLabelsAtCapture,true);
 assert.equal(p.resolvedFutureLabelsAsOf,0);
 assert.equal(p.actualOutcomeAsOf,null);
 assert.equal(p.scheduleIsRunning,false);
 assert.equal(p.workflowStagedInDraft,true);
 assert.ok(Date.parse(p.hypothesisAt)<Date.parse(p.firstCapture.capturedUTC));
 assert.ok(Date.parse(p.firstCapture.capturedUTC)<Date.parse(p.lastCheckedUTC));
 assert.match(p.firstCapture.manifestSha,/^[a-f0-9]{64}$/);
 assert.match(p.firstCapture.receiptSha,/^[a-f0-9]{64}$/);
 assert.match(p.protocolSha,/^[a-f0-9]{64}$/);
 assert.equal(p.executionPermission,"NONE");
});

test("Schedule rotates assets deterministically and marks all uncaptured future slots dormant",()=>{
 const p=VETO_PROSPECTIVE_P002;
 assert.deepEqual(p.scheduledSlotsUTC,[0,6,12,18]);
 assert.equal(p.assets.length,10);
 const markers=p002ScheduleMarkers();
 assert.equal(markers.length,5);
 assert.deepEqual(markers.map(x=>x.asset),["BTC","ETH","SOL","BNB","XRP"]);
 assert.deepEqual(markers.map(x=>x.complete),[true,false,false,false,false]);
 assert.ok(markers.every((x,i)=>x.index===i));
 for(let i=1;i<markers.length;i++)
   assert.equal(Date.parse(markers[i].at)-Date.parse(markers[i-1].at),6*60*60*1000);
 assert.equal(p.trialDaysGoal,28);
 assert.equal(p.separatedSlotsGoal,20);
 assert.equal(p.trainingCacheAttested,false);
 assert.deepEqual(p002ScientificGates().map(x=>x.pass),[true,true,false,false,false,false]);
});

test("Repository source-lock and workflow keep trading authority and lookahead disabled",()=>{
 const source=readFileSync("research/alpha-factory/AF-P002-lock-six-hour-slot.sql","utf8");
 const script=readFileSync("services/veto_intelligence/veto_intelligence/alpha_factory_prospective_p002.py","utf8");
 const workflow=readFileSync(".github/workflows/alpha-factory-p002-episodic.yml","utf8");
 const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
 assert.match(source,/forward_return_bps is null/);
 assert.match(source,/resolved_at is null/);
 assert.match(source,/interval '6 hours'/);
 assert.match(source,/limit 1/);
 assert.match(source,/on conflict\(stream_id,idempotency_key\) do nothing/i);
 assert.match(source,/AF-P002-SLOT-/);
 const firstReview=readFileSync("research/alpha-factory/AF-P002-first-slot-evaluate.sql","utf8");
 const outcomeSql=readFileSync("research/alpha-factory/AF-P002-first-slot-record-matured.sql","utf8");
 assert.match(firstReview,/original_source_rows_unchanged/);
 assert.match(firstReview,/future_labels_resolved_strictly_after_capture/);
 assert.match(firstReview,/interval '600 seconds'/);
 assert.match(outcomeSql,/ready_to_commit_result/);
 assert.match(outcomeSql,/AF-P002-OUTCOME-000000/);
 assert.match(outcomeSql,/on conflict\(stream_id,idempotency_key\) do nothing/);
 assert.doesNotMatch(firstReview,/\b(insert into|update veto\.|delete from|drop table)\b/i);
 assert.match(script,/Source label timestamp|Future label cannot be visible/i);
 assert.match(script,/MIN_MATURITY = timedelta\(seconds=600\)/);
 assert.match(script,/append_receipt/);
 assert.match(script,/PENDING_LABELS/);
 assert.match(workflow,/11 0,6,12,18/);
 assert.match(workflow,/VETO_ALPHA_RESEARCH_DATABASE_URL/);
 assert.match(workflow,/contents: read/);
 assert.match(page,/VETO_PROSPECTIVE_P002/);
 assert.match(page,/p002ScheduleMarkers/);
 assert.match(page,/p002ScientificGates/);
 assert.match(page,/NOT yet running|не работает автоматически/);
});
