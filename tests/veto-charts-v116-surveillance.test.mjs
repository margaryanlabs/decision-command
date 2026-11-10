import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import test from "node:test";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=read("supabase/migrations/20261110185000_veto_charts_v116_paper_surveillance.sql");
const worker=read("supabase/functions/veto-chart-paper-worker/index.ts");
const strategy=read("supabase/functions/veto-chart-paper-worker/strategy.ts");
const ui=read("src/components/charts/veto-charts-v116-surveillance.tsx");
const evidence=read("src/components/charts/veto-charts-v115-evidence.tsx");
test("V116 source fingerprint is the EXACT deployed evaluator Git blob hash",()=>{
 const bytes=Buffer.from(strategy,"utf8");
 const hash=createHash("sha1").update(Buffer.from("blob "+bytes.length+"\0")).update(bytes)
   .digest("hex").slice(0,12);
 const m=worker.match(/PAPER_EVALUATOR_SOURCE = "([a-f0-9]{12})"/);
 assert.ok(m,"worker must expose a hardcoded source fingerprint");
 assert.equal(m[1],hash,"changing evaluator source without bumping the worker's tag must fail");
 assert.match(worker,/PV:\$\{PAPER_EVALUATOR_SOURCE\}/);
 assert.match(worker,/p_reason:.*signal\.reason/);
 assert.match(worker,/veto_chart_paper_scheduler_ok/,"scheduler authentication must stay in place");
 assert.doesNotMatch(worker,/sendOrder|placeOrder|privateKey|apiSecret/i);
});
test("V116 monitoring RPC has strict owner authorization, no guest permission and read-only body",()=>{
 assert.match(sql,/CREATE OR REPLACE FUNCTION public\.veto_chart_paper_surveillance\(p_run_id uuid\)/);
 assert.match(sql,/SECURITY DEFINER/);
 assert.match(sql,/SET search_path=''/);
 assert.match(sql,/IF v_owner IS NULL THEN RAISE EXCEPTION 'SIGN_IN_REQUIRED'/);
 assert.match(sql,/owner_user_id=v_owner AND NOT public_observer/);
 assert.match(sql,/PAPER_RUN_NOT_FOUND/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.veto_chart_paper_surveillance\(uuid\)\s+FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.veto_chart_paper_surveillance\(uuid\)\s+TO authenticated/);
 assert.doesNotMatch(sql,/\bINSERT INTO\b|\bDELETE FROM\b|\bUPDATE public\./i);
});
test("V116 uses two fixed disjoint 24h windows, never cherry-picked by profit",()=>{
 assert.match(sql,/FOR v_boundary IN SELECT v_now UNION ALL SELECT v_now-interval '24 hours'/);
 assert.match(sql,/v_start := v_finish-interval '24 hours'/);
 assert.match(sql,/t\.slot>=v_start AND t\.slot<v_finish/);
 assert.match(sql,/v_coverage_pct := round\(100\*v_ticks::numeric\/1440,2\)/);
 assert.match(sql,/v_recent_pct<0 AND v_recent_pct<=v_previous_pct-1/);
 assert.match(sql,/v_recent_closes<10 OR v_previous_closes<10/);
 assert.match(sql,/v_recent_coverage<95 OR v_previous_coverage<95/);
 assert.match(sql,/v_run\.last_observed_at>=v_now-interval '5 minutes'/);
});
test("V116 distinguishes incomplete historical version provenance from code transitions",()=>{
 assert.match(sql,/UNATTESTED_HISTORY/);
 assert.match(sql,/PARTIALLY_TAGGED_HISTORY/);
 assert.match(sql,/MULTIPLE_EVALUATOR_VERSIONS/);
 assert.match(sql,/SINGLE_EVALUATOR_SOURCE_TAG/);
 assert.match(sql,/PV:\(\[0-9a-f\]\{12\}\)/);
 assert.match(sql,/'execution_risk_policy_version','NOT_ATTESTED'/);
 assert.match(sql,/'historical_strategy_changes_verified',false/);
 assert.match(sql,/'statistical_significance_verified',false/);
 assert.match(sql,/'eligible_for_real_trading',false/);
});
test("V116 UI is gated and integrated into BOTH public and owner Paper evidence",()=>{
 assert.match(evidence,/VetoChartsPaperSurveillance/);
 assert.match(evidence,/publicObserver=\{publicObserver\}/);
 assert.match(ui,/data-v116-surveillance/);
 assert.match(ui,/rpc\("veto_chart_paper_surveillance",\{p_run_id:runId\}\)/);
 assert.match(ui,/x\.eligible_for_real_trading!==false/);
 assert.match(ui,/x\.statistical_significance_verified!==false/);
 assert.match(ui,/x\.historical_strategy_changes_verified!==false/);
 assert.match(ui,/Версия|версии|версию/);
 assert.match(ui,/RESEARCH ONLY/);
 assert.doesNotMatch(ui,/sendOrder|createOrder|privateKey|apiSecret/);
});
