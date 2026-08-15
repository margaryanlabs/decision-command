create table if not exists veto.cross_asset_research_saturation_audits (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  experiment_id text not null,
  state text not null,
  marginal_information_gain numeric not null,
  output_multiplier numeric not null,
  release_multiplier numeric not null,
  reason text not null
);

create index if not exists cross_asset_research_saturation_experiment_created_idx
  on veto.cross_asset_research_saturation_audits (experiment_id, created_at desc);

create or replace view veto.latest_cross_asset_research_saturation as
select distinct on (experiment_id)
  experiment_id,
  created_at,
  state,
  marginal_information_gain,
  output_multiplier,
  release_multiplier,
  reason
from veto.cross_asset_research_saturation_audits
order by experiment_id, created_at desc;
