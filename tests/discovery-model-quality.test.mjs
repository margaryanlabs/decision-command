import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const sql = readFileSync(new URL("../db/migrations/20261018_veto_model_quality_diagnostics_v1.sql",import.meta.url),"utf8");
const ui = readFileSync(new URL("../src/components/public/discovery-model-quality.tsx",import.meta.url),"utf8");
const parent = readFileSync(new URL("../src/components/public/discovery-server-lab.tsx",import.meta.url),"utf8");

test("diagnoses only independently settled future cases with verified source chain",()=>{
 for(const token of [
   "public.veto_discovery_sr_case_proof",
   "proof.proof_status='VERIFIED_DATABASE_CHAIN'",
   "proof.baseline_verified=true",
   "proof.outcome_verified=true",
   "o.assessed_at>=h.registered_at",
   "not exists",
   "on conflict(hypothesis_id) do nothing"
 ]) assert.ok(sql.includes(token),token);
});
test("wrong sign, too-small move and absent future data cannot become claimed wins",()=>{
 assert.match(sql,/when outcome_status='MISSING_FUTURE_QUOTE' then 'MISSING_FUTURE_RECEIPT'/);
 assert.match(sql,/when outcome_status='SUPPORTED' then 'CONDITION_OBSERVED'/);
 assert.match(sql,/when direction='ABSOLUTE' then 'BELOW_ABSOLUTE_THRESHOLD'/);
 assert.match(sql,/when scored_move_pct<=0 then 'WRONG_DIRECTION'/);
 assert.match(sql,/else 'BELOW_MOVE_THRESHOLD'/);
 assert.match(sql,/outcome_status='NOT_SUPPORTED' and scored_move_pct<frozen_threshold_pct/);
 assert.match(sql,/classification='WRONG_DIRECTION' and direction in \('UP','DOWN'\) and scored_move_pct<=0/);
 assert.match(sql,/classification='BELOW_MOVE_THRESHOLD' and direction in \('UP','DOWN'\)/);
});
test("model results are immutable and anonymous reads have no write privilege",()=>{
 assert.match(sql,/alter table public.veto_discovery_sr_quality_diagnostics enable row level security/);
 assert.match(sql,/veto_discovery_sr_quality_immutable/);
 assert.match(sql,/grant select on public.veto_discovery_sr_quality_diagnostics to anon,authenticated/);
 assert.match(sql,/revoke all on function public.veto_discovery_sr_score_quality\(\) from public,anon,authenticated/);
 assert.match(sql,/veto-discovery-quality-diagnostics-minute/);
 assert.match(sql,/pg_try_advisory_xact_lock/);
});
test("version registry does not pretend existing v1 was prospectively registered there",()=>{
 assert.match(sql,/'EXISTING_PROTOCOL'/);
 assert.match(sql,/PREREGISTERED_FUTURE/);
 assert.match(sql,/automatic_model_promotion boolean not null default false check\(not automatic_model_promotion\)/);
 assert.match(sql,/minimum_mature_cases integer not null check\(minimum_mature_cases>=30\)/);
 assert.match(sql,/minimum_utc_weeks integer not null check\(minimum_utc_weeks>=3\)/);
 assert.match(sql,/veto_discovery_sr_model_registry_immutable/);
});
test("review requires maturity across UTC weeks and both fixed temporal cohorts",()=>{
 assert.match(sql,/count\(distinct case when d.outcome_status in/);
 assert.match(sql,/date_trunc\('week',d.registered_at at time zone 'UTC'\)/);
 assert.match(sql,/observed_followups>=coalesce\(r.minimum_mature_cases,30\)/);
 assert.match(sql,/observed_utc_weeks>=coalesce\(r.minimum_utc_weeks,3\)/);
 assert.match(sql,/validation_week_cases>0 and exploration_week_cases>0/);
 assert.match(sql,/not_yet_diagnosed=0/);
 assert.match(sql,/READY_FOR_HUMAN_REVIEW/);
 assert.match(sql,/false as independently_validated/);
 assert.match(sql,/false as eligible_for_trading/);
 assert.match(sql,/with \(security_invoker=true\)/);
});
test("model quality console distinguishes immature observations from evidence and forbids promotion",()=>{
 assert.match(parent,/<DiscoveryModelQuality \/>/);
 assert.match(ui,/veto_discovery_sr_quality_diagnostics\?select=/);
 assert.match(ui,/veto_discovery_sr_quality_summary\?select=/);
 assert.match(ui,/veto_discovery_sr_model_registry\?select=/);
 assert.match(ui,/INSUFFICIENT_EVIDENCE/);
 assert.match(ui,/MODEL NOT VALIDATED/);
 assert.match(ui,/NO AUTOMATIC PROMOTION/);
 assert.match(ui,/not retroactively claimed|NOT retroactively claimed/);
 assert.match(ui,/not proof of predictive edge|NOT proof of predictive edge/);
 assert.doesNotMatch(ui,/placeOrder|executeTrade|verified_win_rate|guaranteedAlpha/);
});
