import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const migration=readFileSync(new URL("../db/migrations/20261019_veto_shadow_positive_edge_v2.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/public/live-shadow-watch-v2.tsx",import.meta.url),"utf8");
const parent=readFileSync(new URL("../src/components/public/live-entry-forensics.tsx",import.meta.url),"utf8");

test("V2 prospective research never edits champion Admission or v1 research",()=>{
 assert.match(migration,/veto-low-score-positive-edge-shadow-v2/);
 assert.match(migration,/a\.champion_action='WAIT'/);
 assert.match(migration,/a\.score>=40 and a\.score<64/);
 assert.match(migration,/a\.coverage>=80 and a\.net_edge_bps>0/);
 assert.match(migration,/pg_catalog\.cardinality\(a\.hard_vetoes\)=0/);
 assert.match(migration,/a\.safety_verdict in \('CLEAN','CAUTION'\)/);
 assert.doesNotMatch(migration,/update\s+(?:public\.)?veto_trade_admission/i);
 assert.doesNotMatch(migration,/delete\s+from\s+(?:public\.)?veto_trade_admission/i);
});
test("every case freezes a source-fresh price before the forecast horizon",()=>{
 assert.match(migration,/a\.captured_at between clock_timestamp\(\)-interval '60 seconds' and clock_timestamp\(\)/);
 assert.match(migration,/a\.source_current and a\.source_expires_at>clock_timestamp\(\)/);
 assert.match(migration,/t\.observed_at<=clock_timestamp\(\)/);
 assert.match(migration,/t\.observed_at>=clock_timestamp\(\)-interval '90 seconds'/);
 assert.match(migration,/clock_timestamp\(\)\+interval '15 minutes'/);
 assert.match(migration,/baseline_at<=enrolled_at/);
 assert.match(migration,/old\.enrolled_at>clock_timestamp\(\)-interval '30 minutes'/);
 assert.match(migration,/select public\.veto_entry_capture_and_shadow\(\)/);
});
test("future outcomes require immutable independently-observed price after due",()=>{
 assert.match(migration,/t\.request_id>c\.baseline_request_id/);
 assert.match(migration,/t\.observed_at>=c\.target_at/);
 assert.match(migration,/t\.observed_at<=c\.target_at\+interval '2 minutes'/);
 assert.match(migration,/c\.target_at<=clock_timestamp\(\)/);
 assert.match(migration,/where follow_request_id is not null or clock_timestamp\(\)>target_at\+interval '2 minutes'/);
 assert.match(migration,/MISSING_FUTURE_PRICE/);
 assert.match(migration,/veto_entry_shadow_v2_case_immutable/);
 assert.match(migration,/veto_entry_shadow_v2_outcome_immutable/);
 assert.match(migration,/false as independently_validated/);
 assert.match(migration,/false as trading_authorized/);
});
test("anonymous users cannot mint V2 cases or call scheduled research workers",()=>{
 assert.match(migration,/grant select on public\.veto_entry_shadow_v2_cases to anon,authenticated/);
 assert.match(migration,/grant select on public\.veto_entry_shadow_v2_outcomes to anon,authenticated/);
 assert.match(migration,/revoke all on function public\.veto_entry_shadow_v2_enroll\(\) from public,anon,authenticated/);
 assert.match(migration,/revoke all on function public\.veto_entry_capture_and_shadow\(\) from public,anon,authenticated/);
 assert.match(migration,/revoke all on function public\.veto_entry_shadow_v2_settle\(\) from public,anon,authenticated/);
 assert.match(migration,/with \(security_invoker=true\)/);
});
test("UI shows research-only sourced outcome counts, never invented ENTRY/win metrics",()=>{
 assert.match(parent,/<LiveShadowWatchV2 \/>/);
 assert.match(ui,/veto_entry_shadow_v2_summary\?select=/);
 assert.match(ui,/veto_entry_shadow_v2_cases\?select=/);
 assert.match(ui,/veto_entry_shadow_v2_outcomes\?select=/);
 assert.match(ui,/FUTURE_PRICE_OBSERVED/);
 assert.match(ui,/MISSING_FUTURE_PRICE/);
 assert.match(ui,/no hard veto/i);
 assert.match(ui,/production 64-point admission policy is unchanged/);
 assert.match(ui,/No pre-registered V2 candidates yet/);
 assert.doesNotMatch(ui,/placeOrder|submitOrder|guaranteedWin|predictedWinRate/);
});
