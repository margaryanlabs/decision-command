create table if not exists veto.event_policy_registry (
  id bigserial primary key,
  policy_id text not null,
  event_regime text not null,
  role text not null check (role in ('CHAMPION','CHALLENGER')),
  eval_n integer not null default 0,
  holdout_windows integer not null default 0,
  mean_edge_bps numeric not null default 0,
  win_rate numeric not null default 0,
  max_drawdown_bps numeric not null default 0,
  recent_edge_bps numeric not null default 0,
  liquidity_pass_rate numeric not null default 0,
  allocation_cap numeric not null default 0,
  calculation_version text not null default 'v1',
  evaluated_at timestamptz not null default now(),
  unique(policy_id, event_regime, role, calculation_version)
);

create index if not exists event_policy_registry_lookup_idx
  on veto.event_policy_registry(event_regime, role, evaluated_at desc);

create table if not exists veto.event_policy_runtime_decisions (
  id bigserial primary key,
  observed_at timestamptz not null default now(),
  event_regime text not null,
  decision text not null,
  policy_id text,
  allocation_cap numeric not null default 0,
  source text not null,
  reason text not null
);

create or replace view veto.latest_event_policy_by_regime as
select distinct on (event_regime, policy_id)
  event_regime, policy_id, role, eval_n, holdout_windows, mean_edge_bps,
  win_rate, max_drawdown_bps, recent_edge_bps, liquidity_pass_rate,
  allocation_cap, calculation_version, evaluated_at
from veto.event_policy_registry
order by event_regime, policy_id, evaluated_at desc;
