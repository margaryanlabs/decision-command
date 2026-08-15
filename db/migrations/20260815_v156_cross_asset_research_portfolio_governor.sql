create table if not exists veto.cross_asset_research_cluster_allocations (
  id uuid primary key default gen_random_uuid(),
  allocation_cycle_id text not null,
  experiment_id text not null,
  cluster_key text not null,
  input_multiplier numeric not null,
  output_multiplier numeric not null,
  cluster_cap numeric not null,
  reason text not null,
  calculation_version text not null default 'v156',
  created_at timestamptz not null default now()
);

create table if not exists veto.cross_asset_research_portfolio_decisions (
  id uuid primary key default gen_random_uuid(),
  allocation_cycle_id text not null,
  global_budget numeric not null,
  pre_cluster_used_budget numeric not null,
  final_total_multiplier numeric not null,
  cluster_cap numeric not null,
  decision_payload jsonb not null default '{}'::jsonb,
  calculation_version text not null default 'v156',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_research_cluster_allocations_cycle
  on veto.cross_asset_research_cluster_allocations (allocation_cycle_id, created_at desc);

create index if not exists idx_cross_asset_research_portfolio_decisions_cycle
  on veto.cross_asset_research_portfolio_decisions (allocation_cycle_id, created_at desc);
