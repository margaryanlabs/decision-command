-- Public-safe projection of canonical VETO decision-quality proof.
-- Additive only. Private traces, account context and raw evidence remain in veto schema.

create table if not exists public.veto_decision_quality_latest (
  scope_key text not null,
  model_version text not null,
  computed_at timestamptz not null,
  sample_status text not null check (sample_status in ('INSUFFICIENT','OBSERVED')),
  n_closed_loop integer not null default 0 check (n_closed_loop >= 0),
  overall_score numeric,
  calibration_score numeric,
  coverage_score numeric,
  net_edge_score numeric,
  veto_quality_score numeric,
  execution_score numeric,
  regime_robustness_score numeric,
  weaknesses text[] not null default '{}',
  baseline_comparison jsonb not null default '{}'::jsonb,
  methodology_version text not null,
  updated_at timestamptz not null default now(),
  primary key (scope_key, model_version)
);

alter table public.veto_decision_quality_latest enable row level security;
revoke all on public.veto_decision_quality_latest from public, anon, authenticated;
grant select on public.veto_decision_quality_latest to anon, authenticated;

drop policy if exists decision_quality_latest_read
  on public.veto_decision_quality_latest;
create policy decision_quality_latest_read
  on public.veto_decision_quality_latest
  for select to anon, authenticated
  using (true);

do $runtime_decision_quality_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select, insert, update on public.veto_decision_quality_latest
      to veto_intelligence_runtime;
    drop policy if exists runtime_all on public.veto_decision_quality_latest;
    create policy runtime_all
      on public.veto_decision_quality_latest
      for all to veto_intelligence_runtime
      using (true) with check (true);
  end if;
end
$runtime_decision_quality_grant$;

comment on table public.veto_decision_quality_latest is
  'Public-safe decision-quality scorecard. Baseline comparisons are descriptive overlapping market observations, not executable portfolio PnL.';
