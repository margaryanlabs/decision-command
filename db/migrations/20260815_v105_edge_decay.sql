create table if not exists veto.edge_decay_assessments (
  id uuid primary key default gen_random_uuid(),
  policy_id text not null,
  exchange text not null,
  symbol text not null,
  strategy_mode text not null,
  primary_regime text not null,
  baseline_n integer not null,
  recent_n integer not null,
  baseline_mean_bps numeric not null,
  recent_mean_bps numeric not null,
  baseline_win_rate numeric not null,
  recent_win_rate numeric not null,
  edge_retention numeric not null,
  hit_rate_drop numeric not null,
  calibration_shift numeric,
  state text not null check (state in ('STABLE','WATCH','DECAYED')),
  allocation_cap numeric not null default 0,
  reason text not null,
  observed_at timestamptz not null default now()
);

create index if not exists edge_decay_lookup_idx
  on veto.edge_decay_assessments(exchange, symbol, strategy_mode, primary_regime, observed_at desc);

create or replace view veto.latest_edge_decay_assessment as
select distinct on (policy_id, exchange, symbol, strategy_mode, primary_regime)
  *
from veto.edge_decay_assessments
order by policy_id, exchange, symbol, strategy_mode, primary_regime, observed_at desc;
