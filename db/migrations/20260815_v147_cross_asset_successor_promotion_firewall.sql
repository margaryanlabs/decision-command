create table if not exists veto.cross_asset_successor_promotion_firewall (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  retired_lineage_id text not null,
  successor_lineage_id text not null,
  state text not null check (state in ('LOCKED','OBSERVE','ELIGIBLE_STANDARD_PIPELINE')),
  post_rebirth_paired_episodes integer not null default 0,
  independent_periods integer not null default 0,
  posterior_superiority numeric,
  balance_passed boolean not null default false,
  selection_bias_clear boolean not null default false,
  censoring_passed boolean not null default false,
  cross_stratum_robustness_passed boolean not null default false,
  temporal_robustness_passed boolean not null default false,
  relapse_free boolean not null default false,
  size_multiplier numeric not null default 0,
  may_enter_standard_promotion_pipeline boolean not null default false,
  reason text not null,
  calculation_version text not null default 'v147',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_successor_promotion_firewall
  on veto.cross_asset_successor_promotion_firewall (
    source_asset, target_asset, event_type, retired_lineage_id, successor_lineage_id, created_at desc
  );

create or replace view veto.latest_cross_asset_successor_promotion_firewall as
select distinct on (source_asset, target_asset, event_type, retired_lineage_id, successor_lineage_id)
  *
from veto.cross_asset_successor_promotion_firewall
order by source_asset, target_asset, event_type, retired_lineage_id, successor_lineage_id, created_at desc, id desc;
