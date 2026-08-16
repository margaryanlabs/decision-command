create table if not exists veto.cross_asset_canary_treatment_persistence_audits (
  id uuid primary key default gen_random_uuid(),
  change_id text not null,
  context_key text not null,
  assessment_state text not null,
  initial_effect_bps double precision not null,
  terminal_effect_bps double precision not null,
  retention_ratio double precision not null,
  estimated_half_life_windows double precision,
  positive_window_fraction double precision not null,
  observed_horizon integer not null,
  rollout_action text not null,
  allocation_cap double precision not null default 0,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_canary_treatment_persistence_change_context
  on veto.cross_asset_canary_treatment_persistence_audits(change_id, context_key, created_at desc);

create or replace view veto.latest_cross_asset_canary_treatment_persistence as
select distinct on (change_id, context_key) *
from veto.cross_asset_canary_treatment_persistence_audits
order by change_id, context_key, created_at desc;
