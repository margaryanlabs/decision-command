create table if not exists veto.cross_asset_context_scoped_rollout_decisions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  rollout_id text not null,
  context_key text not null,
  action text not null,
  reason text not null,
  upstream_multiplier numeric not null,
  final_multiplier numeric not null,
  portability_state text,
  treatment_effect_bps numeric,
  evidence_windows integer,
  provenance_ok boolean,
  policy_lineage text,
  control_lineage text
);

create index if not exists cross_asset_context_scoped_rollout_lookup
  on veto.cross_asset_context_scoped_rollout_decisions (rollout_id, context_key, created_at desc);

create or replace view veto.cross_asset_context_scoped_rollout_latest as
select distinct on (rollout_id, context_key) *
from veto.cross_asset_context_scoped_rollout_decisions
order by rollout_id, context_key, created_at desc;
