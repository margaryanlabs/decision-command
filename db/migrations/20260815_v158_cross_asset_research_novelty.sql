create table if not exists veto.cross_asset_research_novelty_audits (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  experiment_id text not null,
  state text not null,
  overlap_ratio numeric not null,
  novelty_multiplier numeric not null,
  target_keys jsonb not null default '[]'::jsonb,
  reason text not null
);

create index if not exists cross_asset_research_novelty_experiment_created_idx
  on veto.cross_asset_research_novelty_audits (experiment_id, created_at desc);

create or replace view veto.latest_cross_asset_research_novelty as
select distinct on (experiment_id)
  experiment_id,
  created_at,
  state,
  overlap_ratio,
  novelty_multiplier,
  target_keys,
  reason
from veto.cross_asset_research_novelty_audits
order by experiment_id, created_at desc;
