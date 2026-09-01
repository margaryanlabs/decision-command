-- V195: public bounded regime + validation evidence for VETO LIVE.
--
-- This table is populated by the LIVE proof publisher from the existing V189
-- canonical regime projection plus V190 temporal stability evidence. It does not
-- create a second classifier, infer historical analogues, or grant any authority.

begin;

create table if not exists public.veto_live_regime_latest (
  instrument_id text primary key,
  observed_at timestamptz not null,
  primary_regime text not null,
  regime_confidence numeric not null check(regime_confidence >= 0 and regime_confidence <= 100),
  data_quality_score numeric not null check(data_quality_score >= 0 and data_quality_score <= 100),
  probabilities jsonb not null default '{}'::jsonb check(jsonb_typeof(probabilities)='object'),
  regime_model_version text not null,
  projection_version text not null,
  stability_state text check(stability_state is null or stability_state in ('CONFIRMED','TRANSITION_CANDIDATE','AMBIGUOUS','DATA_GAP')),
  persistence_count integer check(persistence_count is null or persistence_count >= 1),
  top_probability numeric check(top_probability is null or (top_probability >= 0 and top_probability <= 100)),
  runner_up_probability numeric check(runner_up_probability is null or (runner_up_probability >= 0 and runner_up_probability <= 100)),
  top_separation numeric check(top_separation is null or (top_separation >= 0 and top_separation <= 100)),
  probability_l1_delta numeric,
  stability_reasons jsonb not null default '[]'::jsonb check(jsonb_typeof(stability_reasons)='array'),
  stability_methodology_version text,
  source_feature_snapshot text not null,
  feature_schema_version text not null,
  updated_at timestamptz not null default now(),
  grants_decision_authority boolean not null default false check(not grants_decision_authority),
  grants_regime_override_authority boolean not null default false check(not grants_regime_override_authority),
  grants_risk_authority boolean not null default false check(not grants_risk_authority),
  grants_execution_authority boolean not null default false check(not grants_execution_authority)
);

alter table public.veto_live_regime_latest enable row level security;
revoke all on public.veto_live_regime_latest from public,anon,authenticated;
grant select on public.veto_live_regime_latest to anon,authenticated;
drop policy if exists veto_live_regime_latest_public_read on public.veto_live_regime_latest;
create policy veto_live_regime_latest_public_read
  on public.veto_live_regime_latest for select to anon,authenticated using (true);

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on public.veto_live_regime_latest to veto_intelligence_runtime;
  end if;
end
$runtime_access$;

comment on table public.veto_live_regime_latest is
  'Bounded public projection of canonical V189 regime plus V190 stability. No recomputation and no trading/regime override authority.';

-- public.veto_proof_edge_latest already exposes V72 historical replay validation.
-- V195 intentionally does not synthesize "similar historical states" from the V71
-- replay taxonomy because that taxonomy predates the current V189 probabilistic
-- regime classifier. A future similarity layer must compare like-for-like evidence.

commit;
