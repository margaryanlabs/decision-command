create schema if not exists veto;

create table if not exists veto.cross_asset_multihop_assessments (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_type text not null default 'NORMAL',
  origin_asset text not null,
  target_asset text not null,
  state text not null check (state in ('OPEN','PARTIAL','FULLY_PRICED','BROKEN','INSUFFICIENT')),
  cumulative_beta numeric not null,
  cumulative_confidence numeric not null,
  residual_size_multiplier numeric not null,
  open_hops jsonb not null default '[]'::jsonb,
  priced_hops jsonb not null default '[]'::jsonb,
  blocked_hops jsonb not null default '[]'::jsonb,
  hop_assessments jsonb not null default '[]'::jsonb,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_asset_multihop_time_idx
  on veto.cross_asset_multihop_assessments(origin_asset, target_asset, event_type, observed_at desc);

create view veto.latest_cross_asset_multihop_assessment as
select distinct on (origin_asset, target_asset, event_type)
  *
from veto.cross_asset_multihop_assessments
order by origin_asset, target_asset, event_type, observed_at desc;
