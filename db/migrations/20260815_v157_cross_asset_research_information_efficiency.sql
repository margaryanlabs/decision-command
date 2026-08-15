create table if not exists veto.cross_asset_research_information_efficiency_audits (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  experiment_id text not null,
  state text not null,
  expected_information_gain numeric not null,
  risk_efficiency numeric not null,
  episode_efficiency numeric not null,
  time_efficiency numeric not null,
  composite_efficiency numeric not null,
  research_cap_multiplier numeric not null,
  reason text not null
);

create index if not exists cross_asset_research_information_efficiency_experiment_created_idx
  on veto.cross_asset_research_information_efficiency_audits (experiment_id, created_at desc);

create or replace view veto.latest_cross_asset_research_information_efficiency as
select distinct on (experiment_id)
  experiment_id,
  created_at,
  state,
  expected_information_gain,
  risk_efficiency,
  episode_efficiency,
  time_efficiency,
  composite_efficiency,
  research_cap_multiplier,
  reason
from veto.cross_asset_research_information_efficiency_audits
order by experiment_id, created_at desc;
