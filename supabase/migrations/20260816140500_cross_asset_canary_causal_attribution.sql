create table if not exists veto.cross_asset_canary_causal_attribution_audits (
  id uuid primary key default gen_random_uuid(),
  change_id text not null,
  context_key text not null,
  pre_gap_bps double precision not null,
  post_gap_bps double precision not null,
  did_edge_bps double precision not null,
  did_cost_bps double precision not null,
  did_loss_bps double precision not null,
  paired_pre_windows integer not null,
  paired_post_windows integer not null,
  attribution_state text not null,
  rollout_action text not null,
  size_cap double precision not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_canary_causal_change_created
  on veto.cross_asset_canary_causal_attribution_audits(change_id, created_at desc);

create or replace view veto.latest_cross_asset_canary_causal_attribution as
select distinct on (change_id, context_key) *
from veto.cross_asset_canary_causal_attribution_audits
order by change_id, context_key, created_at desc;
