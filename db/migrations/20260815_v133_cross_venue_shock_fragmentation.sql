create table if not exists veto.cross_venue_shock_fragmentation_audits (
  id bigserial primary key,
  assessed_at timestamptz not null default now(),
  event_type text not null,
  symbol text not null,
  state text not null check (state in ('CLEAR','WATCH','FRAGMENTED')),
  consensus_price numeric,
  max_pairwise_divergence_bps numeric not null default 0,
  venue_assessments jsonb not null default '[]'::jsonb,
  reason text not null,
  calculation_version text not null default 'v1'
);

create index if not exists cross_venue_shock_fragmentation_lookup_idx
  on veto.cross_venue_shock_fragmentation_audits (symbol, event_type, assessed_at desc);

create or replace view veto.latest_cross_venue_shock_fragmentation as
select distinct on (symbol, event_type)
  id, assessed_at, event_type, symbol, state, consensus_price,
  max_pairwise_divergence_bps, venue_assessments, reason, calculation_version
from veto.cross_venue_shock_fragmentation_audits
order by symbol, event_type, assessed_at desc, id desc;
