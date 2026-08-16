create table if not exists veto.cross_asset_treatment_portability_audits (
  id uuid primary key default gen_random_uuid(),
  change_id text not null,
  assessment_state text not null,
  average_effect_bps double precision not null,
  minimum_effect_bps double precision not null,
  positive_slice_fraction double precision not null,
  critical_slice_pass_fraction double precision not null,
  eligible_slice_count integer not null,
  allocation_multiplier double precision not null,
  reasons jsonb not null default '[]'::jsonb,
  context_snapshot_hash text,
  created_at timestamptz not null default now()
);

create index if not exists cross_asset_treatment_portability_change_idx
  on veto.cross_asset_treatment_portability_audits(change_id, created_at desc);

create or replace view veto.latest_cross_asset_treatment_portability_audits as
select distinct on (change_id) *
from veto.cross_asset_treatment_portability_audits
order by change_id, created_at desc;
