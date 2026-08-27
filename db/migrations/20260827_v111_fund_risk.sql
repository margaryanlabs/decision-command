-- V111: Institutional fund/portfolio hidden concentration layer.
-- Stores organization-authorized risk exposures, not private trader behavioral history.

create table if not exists veto.fund_risk_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  fund_id text not null,
  observed_at timestamptz not null default now(),
  equity_usd numeric not null,
  gross_leverage numeric not null,
  state text not null check(state in ('CLEAR','WATCH','VETO')),
  hidden_concentration boolean not null default false,
  factor_exposures jsonb not null default '{}'::jsonb,
  crowded_factors jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'fund-hidden-concentration-v1'
);

create index if not exists fund_risk_snapshots_org_time_idx
  on veto.fund_risk_snapshots(organization_id,fund_id,observed_at desc);

create table if not exists veto.fund_factor_positions (
  position_id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  fund_id text not null,
  account_id text not null,
  strategy_id text not null,
  instrument_id text not null,
  signed_notional_usd numeric not null,
  factor_exposures jsonb not null default '{}'::jsonb,
  factor_map_version text not null,
  observed_at timestamptz not null default now()
);

create index if not exists fund_factor_positions_org_idx
  on veto.fund_factor_positions(organization_id,fund_id,observed_at desc);

alter table veto.fund_risk_snapshots enable row level security;
alter table veto.fund_factor_positions enable row level security;

-- Service-side institutional layer only until organization membership/RBAC is explicitly wired.
revoke all on veto.fund_risk_snapshots from anon, authenticated;
revoke all on veto.fund_factor_positions from anon, authenticated;

comment on table veto.fund_risk_snapshots is
  'Institutional aggregate risk snapshots. No automatic execution authority.';
comment on table veto.fund_factor_positions is
  'Organization-authorized factor exposures used to detect hidden cross-account concentration.';
