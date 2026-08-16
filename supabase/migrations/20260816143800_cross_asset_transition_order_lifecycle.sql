create table if not exists veto.cross_asset_transition_order_lifecycle_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  context_key text not null,
  transition_state text not null check (transition_state in ('STABLE','BOUNDARY','UNSTABLE','CONTAMINATED')),
  lifecycle_action text not null check (lifecycle_action in ('KEEP','DEFEND','DE_RISK','EMERGENCY_UNWIND','BLOCK')),
  allow_new_entries boolean not null,
  allow_add_to_position boolean not null,
  cancel_order_ids jsonb not null default '[]'::jsonb,
  preserve_protective_order_ids jsonb not null default '[]'::jsonb,
  target_effective_leverage numeric,
  unwind_plan jsonb,
  classifier_provenance_hash text,
  reason text not null
);

create index if not exists idx_cross_asset_transition_order_lifecycle_latest
  on veto.cross_asset_transition_order_lifecycle_decisions(symbol, context_key, observed_at desc);

create or replace view veto.cross_asset_transition_order_lifecycle_latest as
select distinct on (symbol, context_key) *
from veto.cross_asset_transition_order_lifecycle_decisions
order by symbol, context_key, observed_at desc;
