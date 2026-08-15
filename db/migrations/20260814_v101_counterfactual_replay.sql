create schema if not exists veto;

create table if not exists veto.shadow_counterfactual_replays (
  replay_id uuid primary key default gen_random_uuid(),
  shadow_trade_id uuid not null references veto.shadow_trade_results(shadow_trade_id) on delete cascade,
  actual_scenario text not null,
  best_scenario text not null,
  actual_net_pnl_usd numeric not null,
  best_net_pnl_usd numeric not null,
  decision_regret_usd numeric not null,
  calculation_version text not null default 'counterfactual-v1',
  created_at timestamptz not null default now(),
  unique(shadow_trade_id, calculation_version)
);

create table if not exists veto.shadow_counterfactual_outcomes (
  replay_id uuid not null references veto.shadow_counterfactual_replays(replay_id) on delete cascade,
  scenario_name text not null,
  scenario_kind text not null check (scenario_kind in ('ACTUAL','NO_TRADE','SIZE','STOP_TARGET','VENUE_PROXY')),
  net_pnl_usd numeric not null,
  return_bps numeric not null,
  exit_reason text not null,
  filled boolean not null,
  regret_usd_vs_best numeric not null,
  scenario_inputs jsonb not null default '{}'::jsonb,
  primary key(replay_id, scenario_name)
);

create or replace view veto.counterfactual_regret_summary as
select
  t.exchange,
  t.symbol,
  t.strategy_mode,
  coalesce(t.metadata->'regime'->>'primary',t.metadata->>'primary_regime','UNKNOWN') as primary_regime,
  o.scenario_kind,
  count(*) as scenarios,
  avg(o.regret_usd_vs_best) as avg_regret_usd,
  avg(o.return_bps) as avg_counterfactual_return_bps,
  sum(case when o.regret_usd_vs_best = 0 then 1 else 0 end)::numeric / nullif(count(*),0) as best_share
from veto.shadow_counterfactual_outcomes o
join veto.shadow_counterfactual_replays r on r.replay_id=o.replay_id
join veto.shadow_trade_results t on t.shadow_trade_id=r.shadow_trade_id
group by t.exchange,t.symbol,t.strategy_mode,coalesce(t.metadata->'regime'->>'primary',t.metadata->>'primary_regime','UNKNOWN'),o.scenario_kind;

alter table veto.shadow_counterfactual_replays enable row level security;
alter table veto.shadow_counterfactual_outcomes enable row level security;
revoke all on veto.shadow_counterfactual_replays from anon, authenticated;
revoke all on veto.shadow_counterfactual_outcomes from anon, authenticated;
