-- V111: fund / portfolio behavioral intelligence.
-- Organization-scoped risk aggregation. This schema stores exposure summaries,
-- not private personal-edge histories. No automatic execution authority.

create table if not exists veto.fund_accounts (
  fund_id uuid not null,
  account_id text not null,
  display_name text not null,
  equity_usd numeric not null check (equity_usd > 0),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(fund_id, account_id)
);

create table if not exists veto.fund_positions (
  position_id uuid primary key default gen_random_uuid(),
  fund_id uuid not null,
  account_id text not null,
  strategy_id text not null,
  trader_ref text,
  instrument_id text not null,
  signed_notional_usd numeric not null,
  factor_exposures jsonb not null default '{}'::jsonb,
  observed_at timestamptz not null,
  source text not null default 'PORTFOLIO_SNAPSHOT',
  methodology_version text not null default 'fund-intelligence-v1'
);
create index if not exists fund_positions_fund_time_idx on veto.fund_positions(fund_id, observed_at desc);
create index if not exists fund_positions_strategy_idx on veto.fund_positions(fund_id, strategy_id, observed_at desc);

create table if not exists veto.fund_risk_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  fund_id uuid not null,
  observed_at timestamptz not null,
  fund_equity_usd numeric not null check(fund_equity_usd > 0),
  gross_leverage numeric not null,
  state text not null check(state in ('CLEAR','WATCH','VETO')),
  factor_concentrations jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  hard_limits jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'fund-intelligence-v1',
  created_at timestamptz not null default now()
);
create index if not exists fund_risk_snapshots_fund_time_idx on veto.fund_risk_snapshots(fund_id, observed_at desc);

create table if not exists veto.fund_trade_preflights (
  preflight_id uuid primary key default gen_random_uuid(),
  fund_id uuid not null,
  decision_id uuid,
  account_id text not null,
  strategy_id text not null,
  instrument_id text not null,
  assessed_at timestamptz not null default now(),
  before_state text not null,
  after_state text not null,
  incremental_factor_exposure jsonb not null default '{}'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  hard_limits jsonb not null default '[]'::jsonb,
  enforced boolean not null default false,
  methodology_version text not null default 'fund-intelligence-v1'
);
create index if not exists fund_trade_preflights_fund_time_idx on veto.fund_trade_preflights(fund_id, assessed_at desc);

alter table veto.fund_accounts enable row level security;
alter table veto.fund_positions enable row level security;
alter table veto.fund_risk_snapshots enable row level security;
alter table veto.fund_trade_preflights enable row level security;

-- Service/backend only until organization membership/RBAC is explicitly wired.
revoke all on veto.fund_accounts from anon, authenticated;
revoke all on veto.fund_positions from anon, authenticated;
revoke all on veto.fund_risk_snapshots from anon, authenticated;
revoke all on veto.fund_trade_preflights from anon, authenticated;

comment on table veto.fund_positions is
  'Organization-scoped position/exposure observations used for hidden correlated-bet detection.';
comment on table veto.fund_risk_snapshots is
  'Fund-level factor crowding and concentration snapshots. Research/risk layer only.';
comment on table veto.fund_trade_preflights is
  'Counterfactual fund impact of a proposed trade; enforcement remains explicit and false by default.';
