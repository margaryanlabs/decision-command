-- VETO SCIENTIFIC FORWARD PAPER v1 — opt-in, isolated, unverified observation plane.
-- NOT a trading bot. DOES NOT touch paper_portfolios/paper_execution_intents,
-- user broker accounts, decisions, production orders or Proof-of-Edge.
-- Apply manually after review to the intended VETO Postgres instance only.
-- No run is auto-created, no automatic public exposure (publish_public=false).
create schema if not exists veto;

create table if not exists veto.research_forward_runs (
  run_key text primary key check (length(run_key) between 8 and 100),
  symbol text not null check (symbol in ('BTC','ETH','SOL')),
  protocol text not null default 'veto-research-forward-v1'
    check (protocol = 'veto-research-forward-v1'),
  label text not null,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','HALTED')),
  source_class text not null default 'VETO_FEATURE_SNAPSHOTS_UNVERIFIED'
    check (source_class = 'VETO_FEATURE_SNAPSHOTS_UNVERIFIED'),
  starting_equity_usd numeric(20,8) not null check (starting_equity_usd between 100 and 1000000),
  fee_bps numeric(8,3) not null default 10 check (fee_bps between 0 and 200),
  slippage_bps numeric(8,3) not null default 5 check (slippage_bps between 0 and 200),
  maximum_drawdown_pct numeric(8,3) not null default 25 check (maximum_drawdown_pct between 1 and 100),
  observation_count integer not null default 0 check (observation_count >= 0),
  last_market_ts timestamptz,
  last_received_at timestamptz,
  reason text,
  publish_public boolean not null default false,
  -- Pre-committed rule version, not Proof-of-Edge or independent validation.
  precommitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists veto.research_forward_models (
  run_key text not null references veto.research_forward_runs(run_key) on delete restrict,
  strategy text not null check(strategy in ('sma','breakout','mean-reversion','buy-hold','cash')),
  cash_usd numeric(24,10) not null check(cash_usd >= 0),
  quantity numeric(30,16) not null default 0 check(quantity >= 0),
  cost_basis_usd numeric(24,10) not null default 0 check(cost_basis_usd >= 0),
  fees_usd numeric(24,10) not null default 0 check(fees_usd >= 0),
  realized_pnl_usd numeric(24,10) not null default 0,
  peak_equity_usd numeric(24,10) not null check(peak_equity_usd >= 0),
  pending_side text check(pending_side in ('BUY','SELL')),
  pending_at timestamptz,
  halted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(run_key,strategy),
  check ((pending_side is null and pending_at is null) or
         (pending_side is not null and pending_at is not null))
);

create table if not exists veto.research_forward_observations (
  run_key text not null references veto.research_forward_runs(run_key) on delete restrict,
  market_ts timestamptz not null,
  received_at timestamptz not null,
  reference_price numeric(30,12) not null check(reference_price > 0),
  source_class text not null default 'VETO_FEATURE_SNAPSHOTS_UNVERIFIED'
    check (source_class = 'VETO_FEATURE_SNAPSHOTS_UNVERIFIED'),
  age_at_observation_seconds numeric(10,3) not null
    check(age_at_observation_seconds between -5 and 90),
  -- Deter mismatched restarts; not a cryptographically authoritative timestamp.
  protocol text not null default 'veto-research-forward-v1',
  primary key(run_key,market_ts)
);
create index if not exists research_forward_observations_recent_idx
  on veto.research_forward_observations(run_key,market_ts desc);

create table if not exists veto.research_forward_fills (
  run_key text not null references veto.research_forward_runs(run_key) on delete restrict,
  strategy text not null,
  filled_ts timestamptz not null,
  signal_ts timestamptz not null check(signal_ts < filled_ts),
  side text not null check (side in ('BUY','SELL')),
  reference_price numeric(30,12) not null check(reference_price > 0),
  virtual_execution_price numeric(30,12) not null check(virtual_execution_price > 0),
  quantity numeric(30,16) not null check(quantity > 0),
  notional_usd numeric(24,10) not null check(notional_usd > 0),
  fee_usd numeric(24,10) not null check(fee_usd >= 0),
  realized_pnl_usd numeric(24,10) not null default 0,
  fee_bps numeric(8,3) not null,
  slippage_bps numeric(8,3) not null,
  source_class text not null default 'FORWARD_MODELLED_ONLY'
    check (source_class = 'FORWARD_MODELLED_ONLY'),
  primary key(run_key,strategy,filled_ts),
  foreign key(run_key,strategy) references veto.research_forward_models(run_key,strategy) on delete restrict,
  foreign key(run_key,filled_ts) references veto.research_forward_observations(run_key,market_ts) on delete restrict
);

create table if not exists veto.research_forward_equity_points (
  run_key text not null,
  strategy text not null,
  market_ts timestamptz not null,
  equity_usd numeric(24,10) not null check(equity_usd >= 0),
  cash_usd numeric(24,10) not null check(cash_usd >= 0),
  virtual_exposure_usd numeric(24,10) not null check(virtual_exposure_usd >= 0),
  drawdown_pct numeric(9,5) not null check(drawdown_pct between 0 and 100),
  fees_usd numeric(24,10) not null check(fees_usd >= 0),
  halted boolean not null default false,
  primary key(run_key,strategy,market_ts),
  foreign key(run_key,strategy) references veto.research_forward_models(run_key,strategy) on delete restrict,
  foreign key(run_key,market_ts) references veto.research_forward_observations(run_key,market_ts) on delete restrict
);
create index if not exists research_forward_equity_recent_idx
  on veto.research_forward_equity_points(run_key,market_ts desc);

-- Research history is append-only at DB level; this is NOT evidence against
-- privileged admin tampering and does not create an exchange-signed timestamp.
create or replace function veto.research_forward_deny_history_mutation()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  raise exception 'FORWARD_RESEARCH_HISTORY_IS_APPEND_ONLY';
end;
$$;
drop trigger if exists research_forward_observations_append_only on veto.research_forward_observations;
create trigger research_forward_observations_append_only
  before update or delete on veto.research_forward_observations
  for each row execute function veto.research_forward_deny_history_mutation();
drop trigger if exists research_forward_fills_append_only on veto.research_forward_fills;
create trigger research_forward_fills_append_only
  before update or delete on veto.research_forward_fills
  for each row execute function veto.research_forward_deny_history_mutation();
drop trigger if exists research_forward_equity_append_only on veto.research_forward_equity_points;
create trigger research_forward_equity_append_only
  before update or delete on veto.research_forward_equity_points
  for each row execute function veto.research_forward_deny_history_mutation();

alter table veto.research_forward_runs enable row level security;
alter table veto.research_forward_models enable row level security;
alter table veto.research_forward_observations enable row level security;
alter table veto.research_forward_fills enable row level security;
alter table veto.research_forward_equity_points enable row level security;
revoke all on veto.research_forward_runs,veto.research_forward_models,
  veto.research_forward_observations,veto.research_forward_fills,
  veto.research_forward_equity_points from public,anon,authenticated;

-- Exact, operator-approved public projection: default is PRIVATE. No account
-- PII or trading credentials are ever included. Do not enable publication
-- until a human has reviewed the dataset and the scientific claims.
create or replace function public.veto_research_forward_public_snapshot()
returns jsonb
language sql stable security definer
set search_path=pg_catalog,public,veto
as $$
  select jsonb_build_object(
    'schemaVersion',1,
    'researchAuthority','NOT_VALIDATED',
    'tradingEnabled',false,
    'dataAuthenticity','UNVERIFIED_CANONICAL_FEATURE',
    'protocol',r.protocol,
    'runKey',r.run_key,
    'status',r.status,
    'symbol',r.symbol,
    'sourceClass',r.source_class,
    'startingEquityUsd',r.starting_equity_usd,
    'feeBps',r.fee_bps,
    'slippageBps',r.slippage_bps,
    'maxDrawdownLimitPct',r.maximum_drawdown_pct,
    'observationCount',r.observation_count,
    'precommittedAt',r.precommitted_at,
    'lastMarketTs',r.last_market_ts,
    'lastReceivedAt',r.last_received_at,
    'models',coalesce((
      select jsonb_agg(jsonb_build_object(
        'strategy',m.strategy,'cashUsd',m.cash_usd,'quantity',m.quantity,
        'costBasisUsd',m.cost_basis_usd,'feesUsd',m.fees_usd,
        'realizedPnlUsd',m.realized_pnl_usd,'halted',m.halted,
        'equityCurve',coalesce((
          select jsonb_agg(jsonb_build_object(
            'time',recent.market_ts,'equityUsd',recent.equity_usd,
            'drawdownPct',recent.drawdown_pct,
            'exposureUsd',recent.virtual_exposure_usd
          ) order by recent.market_ts)
          from (
            select p.market_ts,p.equity_usd,p.drawdown_pct,p.virtual_exposure_usd
              from veto.research_forward_equity_points p
             where p.run_key=r.run_key and p.strategy=m.strategy
             order by p.market_ts desc limit 120
          ) recent
        ),'[]'::jsonb)
      ) order by m.strategy)
      from veto.research_forward_models m where m.run_key=r.run_key
    ),'[]'::jsonb)
  )
  from veto.research_forward_runs r
  where r.publish_public=true and r.status in ('ACTIVE','HALTED')
    and r.observation_count>0
  order by r.updated_at desc
  limit 1;
$$;
revoke all on function public.veto_research_forward_public_snapshot() from public;
grant execute on function public.veto_research_forward_public_snapshot() to anon,authenticated;

comment on function public.veto_research_forward_public_snapshot() is
'Public, explicitly opted-in RESEARCH-ONLY simulated account results. NULL when no operator-published active run. Never a trading or independent statistical validation authority.';
