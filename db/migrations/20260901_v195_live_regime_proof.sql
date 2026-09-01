-- V195: public bounded regime + validation evidence for VETO LIVE.
--
-- This is a read-only projection of existing V189/V190 regime evidence and V72
-- Proof-of-Edge. It does not create a new classifier, infer historical analogues,
-- or grant decision/risk/execution authority.

begin;

create or replace view public.veto_live_regime_context
with (security_invoker = true)
as
select
  rs.instrument_id,
  rs.observed_at,
  rs.primary_regime,
  rs.confidence as regime_confidence,
  rs.data_quality_score,
  rs.probabilities,
  rs.regime_model_version,
  rs.projection_version,
  stability.state as stability_state,
  stability.persistence_count,
  stability.top_probability,
  stability.runner_up_probability,
  stability.top_separation,
  stability.probability_l1_delta,
  stability.reasons as stability_reasons,
  stability.methodology_version as stability_methodology_version,
  false as grants_decision_authority,
  false as grants_risk_authority,
  false as grants_execution_authority
from veto.regime_snapshots rs
left join lateral (
  select a.*
  from veto.regime_stability_assessments a
  where a.instrument_id = rs.instrument_id
    and a.current_observed_at <= rs.observed_at
  order by a.current_observed_at desc, a.id desc
  limit 1
) stability on true;

comment on view public.veto_live_regime_context is
  'Public read-only projection of the canonical V189 current regime plus V190 temporal stability. No regime recomputation or trading authority.';

-- Views inherit privileges from underlying objects under security_invoker, so expose
-- equivalent bounded tables instead of granting public access to the private VETO schema.
create table if not exists public.veto_live_regime_latest (
  instrument_id text primary key,
  observed_at timestamptz not null,
  primary_regime text not null,
  regime_confidence numeric not null check(regime_confidence >= 0 and regime_confidence <= 100),
  data_quality_score numeric not null check(data_quality_score >= 0 and data_quality_score <= 100),
  probabilities jsonb not null default '{}'::jsonb check(jsonb_typeof(probabilities)='object'),
  regime_model_version text not null,
  projection_version text not null,
  stability_state text,
  persistence_count integer,
  top_probability numeric,
  runner_up_probability numeric,
  top_separation numeric,
  probability_l1_delta numeric,
  stability_reasons jsonb not null default '[]'::jsonb check(jsonb_typeof(stability_reasons)='array'),
  stability_methodology_version text,
  updated_at timestamptz not null default now(),
  grants_decision_authority boolean not null default false check(not grants_decision_authority),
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

-- Proof-of-Edge is already a public research read model. V195 deliberately does
-- not synthesize per-regime returns from V71 because that replay regime taxonomy
-- predates the current V189 probabilistic classifier.

commit;
