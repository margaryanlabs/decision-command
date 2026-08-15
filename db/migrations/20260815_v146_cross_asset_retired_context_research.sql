create table if not exists veto.cross_asset_retired_context_research_queue (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  retired_lineage_id text not null,
  candidate_lineage_id text not null,
  generation integer not null,
  state text not null check (state in ('QUEUED','COLLECTING','HOLDOUT','READY_FOR_REBIRTH','REJECTED','BLOCKED')),
  fresh_samples integer not null default 0,
  independent_holdout_windows integer not null default 0,
  posterior_alive numeric,
  holdout_passed boolean not null default false,
  provenance_state text,
  reason text not null,
  calculation_version text not null default 'v146',
  created_at timestamptz not null default now()
);

create unique index if not exists uq_cross_asset_retired_context_candidate_generation
  on veto.cross_asset_retired_context_research_queue (
    source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id, generation
  );

create index if not exists idx_cross_asset_retired_context_research_active
  on veto.cross_asset_retired_context_research_queue (
    source_asset, target_asset, event_type, retired_lineage_id, state, created_at desc
  );

create or replace view veto.latest_cross_asset_retired_context_research_queue as
select distinct on (source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id)
  *
from veto.cross_asset_retired_context_research_queue
order by source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id, generation desc, created_at desc, id desc;
