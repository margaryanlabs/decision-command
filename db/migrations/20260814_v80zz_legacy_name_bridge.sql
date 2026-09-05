-- Lossless bridge between the pre-V81 research/raw schema and the V81 canonical data core.
-- Preserve historical tables and their FK/index relationships under explicit legacy names.

do $bridge$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='veto' and table_name='market_events' and column_name='event_ts'
  ) and not exists (
    select 1 from information_schema.tables
    where table_schema='veto' and table_name='legacy_market_events'
  ) then
    alter table veto.market_events rename to legacy_market_events;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema='veto' and table_name='model_versions' and column_name='feature_schema_version'
  ) and not exists (
    select 1 from information_schema.tables
    where table_schema='veto' and table_name='legacy_model_versions'
  ) then
    alter table veto.model_versions rename to legacy_model_versions;
  end if;
end
$bridge$;

-- V81 uses a new composite model registry. Creating it here makes the following
-- migration idempotent after the legacy table is preserved.
create table if not exists veto.model_versions (
  engine text not null,
  version text not null,
  status text not null check (status in ('RESEARCH','SHADOW','CANARY','ACTIVE','RETIRED','ROLLED_BACK')),
  created_at timestamptz not null default now(),
  created_by text not null,
  training_window tstzrange,
  feature_versions jsonb not null default '{}'::jsonb,
  validation_results jsonb not null default '{}'::jsonb,
  limitations text[] not null default '{}',
  deployment_at timestamptz,
  rollback_version text,
  source_code_reference text,
  methodology jsonb not null default '{}'::jsonb,
  primary key (engine, version)
);
