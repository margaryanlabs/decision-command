import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=(file)=>readFileSync(file,"utf8");
test("HELIX Paper worker refuses funding ledger writes without verified timeline coverage",()=>{
  const worker=source("supabase/functions/veto-helix-paper-worker/index.ts");
  const gate=worker.indexOf("if(!staging.fundingTimelineCompletelyVerified)");
  const rpc=worker.indexOf('const saved=await db.rpc("vc_helix_paper_funding_commit"');
  assert.ok(gate>=0&&rpc>gate,"Must veto BEFORE the modeled funding write");
  assert.match(worker,/HELIX_QA_FUNDING_TIMELINE_UNVERIFIED/);
  assert.match(worker,/p_reason:isRestricted\?"HELIX_QA_FUNDING_SOURCE_RESTRICTED_451"/);
  assert.match(worker,/vc_helix_paper_qa_operator_halt/);
  assert.match(worker,/fundingUnreconciled\.add\(discoveredRun\.runId\)/);
  assert.match(worker,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.doesNotMatch(worker,/fapi\/v1\/order|placeOrder|authSecret|privateKey/);
});
test("HELIX public rate page cannot attest the complete settlement schedule",()=>{
  const feed=source("src/domain/veto-helix-funding-feed.ts");
  const stage=source("src/domain/veto-helix-funding-staging.ts");
  const qa=source("review/helix/qa-runtime-selftest/index.ts");
  assert.match(feed,/pageExhaustedWithoutTruncation:true/);
  assert.match(feed,/settlementScheduleVerified:false/);
  assert.match(feed,/PUBLIC_FUNDING_HISTORY_PAGINATION_REQUIRED/);
  assert.match(stage,/fundingTimelineCompletelyVerified:false/);
  assert.match(stage,/databaseCommitted:false/);
  assert.match(qa,/unverified-funding-schedule-never-authorizes-cash-ledger/);
  assert.match(qa,/one settlement is not independently complete history/);
  assert.match(qa,/empty public page is not independent schedule attestation/);
});
