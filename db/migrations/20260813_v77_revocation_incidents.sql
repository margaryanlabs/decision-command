-- V77 model revocation incident audit trail
create table if not exists public.veto_model_revocation_incidents (
  id uuid primary key default gen_random_uuid(),
  model_version text not null,
  incident_state text not null check (incident_state in ('ACTIVE','REVIEW','REVOKED')),
  reasons text[] not null default '{}',
  rollback_recommended boolean not null default false,
  proof_verdict text,
  degradation_state text,
  sample_size integer not null default 0,
  expectancy_bps numeric,
  profit_factor numeric,
  max_drawdown_bps numeric,
  calibration_error numeric,
  stable_regimes integer not null default 0,
  observed_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists idx_veto_model_revocation_incidents_model_time on public.veto_model_revocation_incidents(model_version, observed_at desc);
alter table public.veto_model_revocation_incidents enable row level security;
revoke all on public.veto_model_revocation_incidents from anon, authenticated;
grant select on public.veto_model_revocation_incidents to anon, authenticated;
drop policy if exists veto_model_revocation_incidents_read on public.veto_model_revocation_incidents;
create policy veto_model_revocation_incidents_read on public.veto_model_revocation_incidents for select to anon, authenticated using (true);
