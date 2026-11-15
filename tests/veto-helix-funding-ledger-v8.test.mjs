import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(p,"utf8");

test("HELIX QA v5 modeled settled funding ledger is owner-read and service-write only",()=>{
  const sql=src("review/helix/qa-funding-ledger-v5.sql");
  assert.match(sql,/CREATE TABLE IF NOT EXISTS public\.vc_helix_paper_funding_events/);
  assert.match(sql,/PRIMARY KEY \(run_id,funding_time\)/);
  assert.match(sql,/UNIQUE \(run_id,event_id\)/);
  assert.match(sql,/FOREIGN KEY\(run_id,ordinal\) REFERENCES public\.vc_helix_paper_ticks/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/owner_user_id=\(SELECT auth\.uid\(\)\)/);
  assert.match(sql,/GRANT SELECT ON public\.vc_helix_paper_funding_events TO authenticated/);
  assert.match(sql,/GRANT SELECT,INSERT ON public\.vc_helix_paper_funding_events TO service_role/);
  assert.match(sql,/SECURITY INVOKER/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.vc_helix_paper_funding_commit[\s\S]*?TO service_role/);
  assert.doesNotMatch(sql,/cron\.schedule\(|veto_chart_paper_agents|vc_billing_orders|supabase\/functions\/veto-chart-paper-worker/);
});
test("HELIX funding and ordinary market ticks share one monotonic sequence and hash chain",()=>{
  const sql=src("review/helix/qa-funding-ledger-v5.sql");
  assert.match(sql,/FOR UPDATE/);
  assert.match(sql,/HELIX_FUNDING_SEQUENCE_CONFLICT/);
  assert.match(sql,/HELIX_FUNDING_CONFLICTING_REPLAY/);
  assert.match(sql,/HELIX_FUNDING_CAPTURE_NOT_MONOTONIC/);
  assert.match(sql,/INSERT INTO public\.vc_helix_paper_ticks/);
  assert.match(sql,/INSERT INTO public\.vc_helix_paper_funding_events/);
  assert.match(sql,/UPDATE public\.vc_helix_paper_runs/);
  assert.match(sql,/pg_catalog\.sha256/);
  assert.match(sql,/sourceIndependentlyAttested',false/);
  assert.match(sql,/actualAccountCashflow',false/);
});
test("HELIX funding ledger independently computes signed cashflows and preserves live quote clock",()=>{
  const sql=src("review/helix/qa-funding-ledger-v5.sql");
  assert.match(sql,/CASE WHEN v_side='LONG' THEN -1 ELSE 1 END/);
  assert.match(sql,/v_balance:=v_old_balance\+v_cashflow/);
  assert.match(sql,/v_new_funding:=v_old_funding\+v_cashflow/);
  assert.match(sql,/p_funding_time > p_source_observed_at - interval '60 seconds'/);
  assert.match(sql,/p_funding_time < p_source_observed_at - interval '7 days'/);
  assert.match(sql,/p_rate_type IS DISTINCT FROM 'Regular'/);
  assert.match(sql,/lastTickAt and last_exchange_at remain market-book clocks/);
  assert.doesNotMatch(sql,/UPDATE public\.vc_helix_paper_runs SET[\s\S]*?last_exchange_at\s*=/);
});
test("HELIX funding DB RLS and LONG/SHORT transaction fixtures are rollback-only",()=>{
  for(const path of ["review/helix/qa-funding-transactional-smoke-v5.sql",
    "review/helix/qa-funding-short-negative-v5.sql"]){
    const sql=src(path);
    assert.match(sql,/BEGIN;/);
    assert.match(sql,/ROLLBACK;\s*$/);
    assert.match(sql,/vc_helix_paper_funding_commit/);
    assert.match(sql,/DUPLICATE/);
    assert.doesNotMatch(sql,/COMMIT;/);
  }
});
test("HELIX source truth labels an API page unverified for coverage and refuses paid/live claims",()=>{
  const feed=src("src/domain/veto-helix-funding-feed.ts");
  const stage=src("src/domain/veto-helix-funding-staging.ts");
  const edge=src("supabase/functions/veto-helix-paper-worker/index.ts");
  assert.match(feed,/settlementScheduleVerified:false/);
  assert.match(feed,/pageExhaustedWithoutTruncation:true/);
  assert.match(stage,/fundingTimelineCompletelyVerified:false/);
  assert.match(stage,/settlementScheduleVerified!==false/);
  assert.match(edge,/HELIX_FUNDING_LEDGER_VERIFIED=false as const/);
  assert.match(edge,/FUNDING_LEDGER_NOT_READY/);
  assert.doesNotMatch(edge,/placeOrder|orderType.*MARKET|fapi\/v1\/order/);
  const cockpit=src("src/components/charts/veto-helix-command-center.tsx");
  assert.match(cockpit,/MODELED_FUNDING/);
  assert.match(cockpit,/vc_helix_paper_funding_events/);
  assert.match(cockpit,/eq\\("run_id",active\\.id\\)/);
  assert.match(cockpit,/MODELED FUNDING \\/ NOT LIVE/);
  assert.match(cockpit,/funding\\.map/);
  assert.match(cockpit,/source_sha256/);
});
