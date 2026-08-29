-- V189: repair the operational regime hot-projection contract.
--
-- ClickHouse regime_history remains the analytical history. Postgres keeps only
-- one current row per instrument so autonomy/runtime readers have a bounded,
-- low-latency projection from the same regime-prob-v1 classification.

begin;

create table if not exists veto.regime_snapshots (
  instrument_id text primary key,
  observed_at timestamptz not null,
  primary_regime text not null,
  confidence numeric not null check(confidence >= 0 and confidence <= 100),
  data_quality_score numeric not null check(data_quality_score >= 0 and data_quality_score <= 100),
  probabilities jsonb not null check(jsonb_typeof(probabilities) = 'object'),
  evidence jsonb not null default '{}'::jsonb check(jsonb_typeof(evidence) = 'object'),
  source_feature_snapshot text not null,
  feature_schema_version text not null,
  regime_model_version text not null,
  projection_version text not null default 'regime-projection-v1',
  updated_at timestamptz not null default now()
);

create index if not exists regime_snapshots_observed_idx
  on veto.regime_snapshots(observed_at desc);
create index if not exists regime_snapshots_primary_idx
  on veto.regime_snapshots(primary_regime, observed_at desc);

alter table veto.regime_snapshots enable row level security;
revoke all on veto.regime_snapshots from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert,update on veto.regime_snapshots to veto_intelligence_runtime;
    drop policy if exists runtime_read_write on veto.regime_snapshots;
    create policy runtime_read_write on veto.regime_snapshots
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.regime_snapshots is
  'Bounded latest operational projection of the same versioned regime classification persisted to analytical history. One row per instrument; not a second classifier.';
comment on column veto.regime_snapshots.source_feature_snapshot is
  'Lineage reference to the exact feature snapshot used by the regime classifier.';
comment on column veto.regime_snapshots.regime_model_version is
  'Version of the classifier that produced this projection; projection logic does not alter it.';

commit;
