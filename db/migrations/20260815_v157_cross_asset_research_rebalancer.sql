create table if not exists veto.cross_asset_research_rebalance_decisions (
  id uuid primary key default gen_random_uuid(),
  rebalance_cycle_id text not null,
  experiment_id text not null,
  previous_multiplier numeric not null,
  target_multiplier numeric not null,
  final_multiplier numeric not null,
  increase_applied numeric not null,
  decrease_applied numeric not null,
  quality_score numeric not null,
  status text not null,
  reason text not null,
  calculation_version text not null default 'v157',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_research_rebalance_cycle
  on veto.cross_asset_research_rebalance_decisions (rebalance_cycle_id, created_at desc);
