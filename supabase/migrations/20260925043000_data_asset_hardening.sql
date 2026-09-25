-- VETO data-asset hardening: reconciliation, ingestion accounting and truthful dataset metadata.
-- Additive only. No historical market or outcome rows are deleted.

create table if not exists veto.ingestion_runtime_counters (
  venue text not null,
  symbol text not null,
  feed text not null,
  received_events bigint not null default 0 check (received_events >= 0),
  persisted_events bigint not null default 0 check (persisted_events >= 0),
  rejected_events bigint not null default 0 check (rejected_events >= 0),
  first_received_at timestamptz,
  last_received_at timestamptz,
  last_persisted_at timestamptz,
  last_rejected_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (venue, symbol, feed)
);

alter table veto.ingestion_runtime_counters enable row level security;
revoke all on veto.ingestion_runtime_counters from public, anon, authenticated;

do $runtime_ingestion_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select, insert, update on veto.ingestion_runtime_counters to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.ingestion_runtime_counters;
    create policy runtime_all on veto.ingestion_runtime_counters
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_ingestion_grant$;

create table if not exists public.veto_data_plane_reconciliation_latest (
  component text primary key,
  provider text,
  venue text,
  symbol text,
  feed text not null,
  physical_rows bigint not null default 0 check (physical_rows >= 0),
  first_event_at timestamptz,
  last_event_at timestamptz,
  received_events bigint,
  persisted_events bigint,
  rejected_events bigint,
  status text not null check (status in ('LIVE','STALE','EMPTY','UNVERIFIED','ERROR')),
  detail jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null default now()
);

alter table public.veto_data_plane_reconciliation_latest enable row level security;
revoke all on public.veto_data_plane_reconciliation_latest from public, anon, authenticated;
grant select on public.veto_data_plane_reconciliation_latest to anon, authenticated;
drop policy if exists data_plane_reconciliation_read on public.veto_data_plane_reconciliation_latest;
create policy data_plane_reconciliation_read
  on public.veto_data_plane_reconciliation_latest for select
  to anon, authenticated using (true);

do $runtime_reconciliation_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select, insert, update on public.veto_data_plane_reconciliation_latest
      to veto_intelligence_runtime;
    drop policy if exists runtime_all on public.veto_data_plane_reconciliation_latest;
    create policy runtime_all on public.veto_data_plane_reconciliation_latest
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_reconciliation_grant$;

alter table public.veto_dataset_flywheel_status
  add column if not exists signal_outcome_records bigint not null default 0,
  add column if not exists calibration_fact_records bigint not null default 0,
  add column if not exists strategy_shadow_outcome_records bigint not null default 0,
  add column if not exists feature_snapshot_records bigint not null default 0,
  add column if not exists last_signal_outcome_at timestamptz;

create or replace function veto.refresh_dataset_flywheel_status()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, veto
as $$
begin
  update public.veto_dataset_flywheel_status
     set decision_records = (select count(*) from veto.decision_records),
         outcome_records = (select count(*) from veto.decision_outcomes),
         counterfactual_records = (select count(*) from veto.counterfactual_outcomes),
         override_records = (select count(*) from veto.human_overrides),
         correction_records = (select count(*) from veto.decision_corrections),
         last_decision_at = (select max(created_at) from veto.decision_records),
         last_outcome_at = (select max(resolved_at) from veto.decision_outcomes),
         signal_outcome_records = (
           select count(*) from veto.signal_outcomes
         ),
         calibration_fact_records = (
           select count(*) from veto.calibration_outcome_facts
         ),
         strategy_shadow_outcome_records = (
           select count(*) from veto.strategy_shadow_outcomes
         ),
         feature_snapshot_records = (
           select count(*) from veto.feature_snapshots
         ),
         last_signal_outcome_at = (
           select max(evaluated_at) from veto.signal_outcomes
         ),
         updated_at = now()
   where singleton = true;
end
$$;

revoke all on function veto.refresh_dataset_flywheel_status()
  from public, anon, authenticated;

do $runtime_flywheel_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant execute on function veto.refresh_dataset_flywheel_status()
      to veto_intelligence_runtime;
  end if;
end
$runtime_flywheel_grant$;

select veto.refresh_dataset_flywheel_status();

-- The raw-provider license registry remains fail-closed until an operator/legal
-- review verifies specific commercial/storage/redistribution terms.
create table if not exists public.veto_derived_data_rights (
  asset_class text primary key,
  rights_status text not null,
  raw_redistribution_allowed boolean not null default false,
  policy text not null,
  updated_at timestamptz not null default now()
);

alter table public.veto_derived_data_rights enable row level security;
revoke all on public.veto_derived_data_rights from public, anon, authenticated;
grant select on public.veto_derived_data_rights to anon, authenticated;
drop policy if exists derived_data_rights_read on public.veto_derived_data_rights;
create policy derived_data_rights_read
  on public.veto_derived_data_rights for select to anon, authenticated using (true);

insert into public.veto_derived_data_rights(asset_class,rights_status,raw_redistribution_allowed,policy)
values
  ('features','VETO_DERIVED_IP_POLICY',false,'VETO-generated feature values and calculation lineage are treated as derived product IP; no raw provider payload redistribution is implied.'),
  ('regimes','VETO_DERIVED_IP_POLICY',false,'VETO-generated regime classifications/probabilities are derived outputs; underlying provider terms remain independently enforceable.'),
  ('signals','VETO_DERIVED_IP_POLICY',false,'VETO-generated signals and evidence structures are derived outputs; provider-native raw data is not licensed for redistribution by this policy.'),
  ('outcomes','VETO_DERIVED_IP_POLICY',false,'VETO-generated measured outcomes/counterfactual classifications are derived research outputs; source market-data rights remain provider-specific.'),
  ('decision_memory','VETO_DERIVED_IP_POLICY',false,'VETO decision-memory and learning artifacts are internal derived IP and convey no redistribution right to provider-native data.')
on conflict(asset_class) do update set
  rights_status=excluded.rights_status,
  raw_redistribution_allowed=excluded.raw_redistribution_allowed,
  policy=excluded.policy,
  updated_at=now();
