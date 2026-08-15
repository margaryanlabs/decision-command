create table if not exists veto.cross_asset_policy_lineages (
  id uuid primary key default gen_random_uuid(),
  context_key text not null,
  lineage_id text not null,
  parent_lineage_id text,
  generation integer not null default 1,
  fingerprint_hash text not null,
  entry_logic jsonb not null default '[]'::jsonb,
  regime_filters jsonb not null default '[]'::jsonb,
  sizing_rules jsonb not null default '[]'::jsonb,
  leverage_rules jsonb not null default '[]'::jsonb,
  stop_rules jsonb not null default '[]'::jsonb,
  target_rules jsonb not null default '[]'::jsonb,
  execution_rules jsonb not null default '[]'::jsonb,
  parameter_vector jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(context_key, lineage_id)
);

create table if not exists veto.cross_asset_policy_mutation_assessments (
  id uuid primary key default gen_random_uuid(),
  context_key text not null,
  retired_lineage_id text not null,
  candidate_lineage_id text not null,
  mutation_state text not null,
  structural_distance numeric not null,
  parameter_distance numeric not null,
  changed_dimensions jsonb not null default '[]'::jsonb,
  rebirth_allowed boolean not null default false,
  reason text not null,
  assessed_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_policy_lineages_context
  on veto.cross_asset_policy_lineages(context_key, generation desc);

create index if not exists idx_cross_asset_policy_mutation_context
  on veto.cross_asset_policy_mutation_assessments(context_key, assessed_at desc);

create or replace view veto.latest_cross_asset_policy_mutation_assessment as
select distinct on (context_key, candidate_lineage_id)
  *
from veto.cross_asset_policy_mutation_assessments
order by context_key, candidate_lineage_id, assessed_at desc;
