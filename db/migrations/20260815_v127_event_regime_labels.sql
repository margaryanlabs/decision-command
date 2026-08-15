create table if not exists veto.event_regime_labels (
  id bigserial primary key,
  observed_at timestamptz not null,
  exchange text,
  symbol text,
  event_type text not null,
  confidence numeric not null,
  scheduled_macro_event text,
  liquidation_pressure numeric,
  spread_z numeric,
  depth_z numeric,
  funding_z numeric,
  realized_vol_z numeric,
  venue_health_critical boolean not null default false,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_event_regime_labels_symbol_time
  on veto.event_regime_labels (symbol, observed_at desc);

create or replace view veto.latest_event_regime_label as
select distinct on (coalesce(exchange, ''), coalesce(symbol, ''))
  exchange,
  symbol,
  observed_at,
  event_type,
  confidence,
  scheduled_macro_event,
  liquidation_pressure,
  spread_z,
  depth_z,
  funding_z,
  realized_vol_z,
  venue_health_critical,
  reason
from veto.event_regime_labels
order by coalesce(exchange, ''), coalesce(symbol, ''), observed_at desc;
