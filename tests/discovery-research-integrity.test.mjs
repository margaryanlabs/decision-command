import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const proofSql=readFileSync(new URL("../db/migrations/20261018_veto_case_provenance_read_model.sql",import.meta.url),"utf8");
const opsSql=readFileSync(new URL("../db/migrations/20261018_veto_discovery_ops_metrics.sql",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/components/public/discovery-integrity-console.tsx",import.meta.url),"utf8");
const parent=readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");

test("read-only proof view respects underlying RLS instead of bypassing permissions",()=>{
 assert.match(proofSql,/with \(security_invoker=true\)/);
 for(const source of [
  "veto_discovery_sr_hypotheses","veto_discovery_sr_outcomes",
  "veto_discovery_sr_ticks","veto_discovery_sr_peer_benchmarks"
 ])assert.ok(proofSql.includes("public."+source));
 assert.match(proofSql,/revoke all on public\.veto_discovery_sr_case_proof from public,anon,authenticated/);
 assert.match(proofSql,/grant select on public\.veto_discovery_sr_case_proof to anon,authenticated/);
 assert.doesNotMatch(proofSql,/security definer/i);
});
test("case proof always checks original source, freeze time and same future receipt",()=>{
 assert.match(proofSql,/b\.request_id=h\.baseline_request_id and b\.symbol=h\.symbol/);
 assert.match(proofSql,/f\.request_id=o\.future_request_id and f\.symbol=h\.symbol/);
 assert.match(proofSql,/baseline_source_price=entry_price/);
 assert.match(proofSql,/baseline_source_at=quote_received_at/);
 assert.match(proofSql,/quote_received_at<=registered_at/);
 assert.match(proofSql,/future_request_id>baseline_request_id/);
 assert.match(proofSql,/future_source_price=future_price/);
 assert.match(proofSql,/future_source_at=future_received_at/);
 assert.match(proofSql,/abs\(recomputed_return-observed_return_pct\)<0\.000001/);
 assert.match(proofSql,/abs\(recomputed_hypothesis_move-hypothesis_move_pct\)<0\.000001/);
 assert.match(proofSql,/outcome_status='NOT_SUPPORTED' and recomputed_hypothesis_move<threshold_pct::double precision/);
 assert.match(proofSql,/BROKEN_BASELINE/);
 assert.match(proofSql,/BROKEN_OUTCOME/);
});
test("unavailable future quote is never retroactively relabeled as success",()=>{
 assert.match(proofSql,/MISSING_FUTURE_QUOTE/);
 assert.match(proofSql,/not exists \(/);
 assert.match(proofSql,/candidate|public\.veto_discovery_sr_ticks t/);
 assert.match(proofSql,/outcome_id is null then null/);
});
test("append-only collector health is read-only and runs every five minutes",()=>{
 assert.match(opsSql,/veto_discovery_sr_ops_receipts enable row level security/);
 assert.match(opsSql,/create trigger veto_discovery_ops_immutable/);
 assert.match(opsSql,/grant select on public\.veto_discovery_sr_ops_receipts to anon,authenticated/);
 assert.match(opsSql,/revoke all on function public\.veto_discovery_sr_capture_ops\(\) from public,anon,authenticated/);
 assert.match(opsSql,/veto-discovery-ops-5minute/);
 assert.match(opsSql,/'\*\/5 \* \* \* \*'/);
 assert.match(opsSql,/BROKEN_BASELINE/);
 assert.match(opsSql,/CHAIN_ERROR/);
 assert.match(opsSql,/pg_total_relation_size/);
});
test("UI exposes honest negative results and does not claim trading execution",()=>{
 assert.match(parent,/<DiscoveryIntegrityConsole now=\{now\}/);
 assert.match(ui,/veto_discovery_sr_case_proof\?select=\*/);
 assert.match(ui,/veto_discovery_sr_ops_receipts\?select=\*/);
 assert.match(ui,/NOT SUPPORTED/);
 assert.match(ui,/SOURCE MISMATCH/);
 assert.match(ui,/NOT exchange cryptographic attestation/);
 assert.match(ui,/NOT a Supabase invoice/);
 assert.doesNotMatch(ui,/tradeSignal|executeOrder|placeOrder|profitabilityGuaranteed/);
});
