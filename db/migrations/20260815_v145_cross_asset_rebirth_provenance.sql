create table if not exists veto.cross_asset_rebirth_provenance_audits (
  id bigserial primary key,
  source_asset text not null,
  target_asset text not null,
  event_type text not null,
  retired_lineage_id text not null,
  candidate_lineage_id text not null,
  state text not null check (state in ('CLEAR','INSUFFICIENT','CONTAMINATED')),
  unique_fresh_samples integer not null default 0,
  independent_holdout_windows integer not null default 0,
  contaminated_samples integer not null default 0,
  duplicate_episode_ids integer not null default 0,
  contamination_rate numeric not null default 0,
  reason text not null,
  calculation_version text not null default 'v145',
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_rebirth_provenance_lookup
  on veto.cross_asset_rebirth_provenance_audits (
    source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id, created_at desc
  );

create or replace view veto.latest_cross_asset_rebirth_provenance as
select distinct on (source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id)
  *
from veto.cross_asset_rebirth_provenance_audits
order by source_asset, target_asset, event_type, retired_lineage_id, candidate_lineage_id, created_at desc, id desc;
