create table if not exists veto.cross_asset_experiment_families (
  id bigserial primary key,
  family_id text not null,
  registration_hash text not null,
  hypothesis_ids jsonb not null default '[]'::jsonb,
  experiment_budget integer not null,
  alpha numeric not null,
  state text not null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists cross_asset_experiment_families_family_idx
  on veto.cross_asset_experiment_families (family_id, created_at desc);

create table if not exists veto.cross_asset_experiment_multiplicity_audits (
  id bigserial primary key,
  family_id text not null,
  total_hypotheses integer not null,
  discoveries integer not null,
  discovery_fraction numeric not null,
  alpha numeric not null,
  experiment_budget integer not null,
  budget_utilization numeric not null,
  state text not null,
  decisions jsonb not null default '[]'::jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists cross_asset_experiment_multiplicity_family_idx
  on veto.cross_asset_experiment_multiplicity_audits (family_id, created_at desc);

create table if not exists veto.cross_asset_multiplicity_promotion_decisions (
  id bigserial primary key,
  family_id text not null,
  state text not null,
  size_multiplier numeric not null,
  may_continue_promotion boolean not null default false,
  reason text,
  created_at timestamptz not null default now()
);

create or replace view veto.latest_cross_asset_experiment_multiplicity as
select distinct on (family_id) *
from veto.cross_asset_experiment_multiplicity_audits
order by family_id, created_at desc;
