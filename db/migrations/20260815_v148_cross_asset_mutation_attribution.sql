create table if not exists veto.cross_asset_mutation_attribution_audits (
  id uuid primary key default gen_random_uuid(),
  context_key text not null,
  retired_lineage_id text not null,
  successor_lineage_id text not null,
  generation integer not null,
  state text not null check (state in ('COMPLETE','INSUFFICIENT','CONFOUNDED')),
  baseline_edge_bps numeric not null,
  full_edge_bps numeric not null,
  total_incremental_edge_bps numeric not null,
  interaction_residual_bps numeric not null,
  component_attributions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists cross_asset_mutation_attribution_lookup_idx
  on veto.cross_asset_mutation_attribution_audits (context_key, successor_lineage_id, generation, created_at desc);

create table if not exists veto.cross_asset_mutation_inheritance_decisions (
  id uuid primary key default gen_random_uuid(),
  context_key text not null,
  source_lineage_id text not null,
  next_generation integer not null,
  state text not null check (state in ('ALLOW','REDUCE','BLOCK')),
  allowed_dimensions text[] not null default '{}',
  blocked_dimensions text[] not null default '{}',
  research_size_cap numeric not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists cross_asset_mutation_inheritance_lookup_idx
  on veto.cross_asset_mutation_inheritance_decisions (context_key, source_lineage_id, next_generation, created_at desc);
