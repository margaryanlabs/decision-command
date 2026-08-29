-- V175: observed fund capital lineage and fail-closed Capital Governor evidence.
--
-- This migration closes the clean-deploy schema gap used by pretrade_runtime_runner.
-- PAPER capital is intentionally excluded: these tables are for observed capital only.

create schema if not exists veto;

create table if not exists veto.fund_accounts (
  fund_id uuid not null,
  account_id text not null,
  equity_usd numeric not null check (equity_usd >= 0),
  observed_at timestamptz not null,
  active boolean not null default true,
  equity_source text not null,
  source_snapshot_ts timestamptz not null,
  source_provenance jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (fund_id, account_id)
);

create index if not exists fund_accounts_active_observed_idx
  on veto.fund_accounts(fund_id, observed_at desc)
  where active = true;

create table if not exists veto.fund_positions (
  position_id uuid primary key default gen_random_uuid(),
  fund_id uuid not null,
  account_id text not null,
  strategy_id text not null,
  instrument_id text not null,
  signed_notional_usd numeric not null,
  observed_at timestamptz not null,
  source_snapshot_ts timestamptz not null,
  source_provenance jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists fund_positions_latest_idx
  on veto.fund_positions(fund_id, account_id, strategy_id, instrument_id, observed_at desc);

create table if not exists veto.capital_governor_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  fund_id uuid not null,
  observed_at timestamptz not null,
  equity_usd numeric not null check (equity_usd > 0),
  peak_equity_usd numeric not null check (peak_equity_usd > 0),
  session_start_equity_usd numeric not null check (session_start_equity_usd > 0),
  daily_pnl_usd numeric not null,
  open_risk_usd numeric not null check (open_risk_usd >= 0),
  consecutive_losses integer not null check (consecutive_losses >= 0),
  system_quality_score numeric not null check (system_quality_score between 0 and 100),
  source_provenance jsonb not null,
  methodology_version text not null default 'capital-governor-observation-v1',
  created_at timestamptz not null default now()
);

create index if not exists capital_governor_snapshots_fund_time_idx
  on veto.capital_governor_snapshots(fund_id, observed_at desc);

alter table veto.fund_accounts enable row level security;
alter table veto.fund_positions enable row level security;
alter table veto.capital_governor_snapshots enable row level security;

-- Observed capital is service-side only. Public/authenticated clients must use
-- explicit read models or RPCs and cannot manufacture observed equity.
revoke all on veto.fund_accounts from anon, authenticated;
revoke all on veto.fund_positions from anon, authenticated;
revoke all on veto.capital_governor_snapshots from anon, authenticated;

comment on table veto.fund_accounts is
  'Current organization-authorized observed account equity. PAPER/simulated equity is forbidden.';
comment on table veto.fund_positions is
  'Observed fund position snapshots used by institutional pretrade risk. PAPER positions are forbidden.';
comment on table veto.capital_governor_snapshots is
  'Auditable observed loss/drawdown/open-risk/system-quality inputs for Capital Governor. Missing or stale evidence must fail closed.';
