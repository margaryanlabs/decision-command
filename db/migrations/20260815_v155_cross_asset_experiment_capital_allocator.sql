create table if not exists veto.cross_asset_experiment_capital_allocations (
  id uuid primary key default gen_random_uuid(),
  allocation_cycle_id text not null,
  experiment_id text not null,
  family_id text not null,
  allocator_state text not null,
  requested_multiplier numeric not null,
  upstream_cap numeric not null,
  allocated_multiplier numeric not null,
  quality_score numeric not null,
  global_budget numeric not null,
  family_budget numeric not null,
  reason text not null,
  calculation_version text not null default 'v155',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_experiment_capital_allocations_cycle
  on veto.cross_asset_experiment_capital_allocations (allocation_cycle_id, created_at desc);

create index if not exists idx_cross_asset_experiment_capital_allocations_experiment
  on veto.cross_asset_experiment_capital_allocations (experiment_id, created_at desc);

create or replace view veto.latest_cross_asset_experiment_capital_allocation as
select distinct on (experiment_id)
  *
from veto.cross_asset_experiment_capital_allocations
order by experiment_id, created_at desc;
