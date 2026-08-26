begin;

create schema if not exists private;

create table if not exists private.veto_portfolios (
    portfolio_id text not null,
    tenant_id text not null,
    owner_subject text not null,
    source text not null,
    observed_at timestamptz not null,
    account_equity_usd numeric not null check (account_equity_usd > 0),
    maximum_gross_leverage numeric not null default 1.5 check (maximum_gross_leverage > 0),
    maximum_asset_concentration numeric not null default 0.35 check (maximum_asset_concentration > 0),
    drawdown_budget_usd numeric null check (drawdown_budget_usd is null or drawdown_budget_usd >= 0),
    revoked_at timestamptz null,
    created_at timestamptz not null default now(),
    primary key (portfolio_id, tenant_id, owner_subject, observed_at)
);

create index if not exists veto_portfolios_owner_latest_idx
    on private.veto_portfolios (tenant_id, owner_subject, portfolio_id, observed_at desc)
    where revoked_at is null;

create table if not exists private.veto_portfolio_positions (
    portfolio_id text not null,
    tenant_id text not null,
    owner_subject text not null,
    observed_at timestamptz not null,
    instrument_id text not null,
    asset text not null,
    signed_notional_usd numeric not null,
    factor_exposures jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    primary key (portfolio_id, tenant_id, owner_subject, observed_at, instrument_id),
    foreign key (portfolio_id, tenant_id, owner_subject, observed_at)
        references private.veto_portfolios (portfolio_id, tenant_id, owner_subject, observed_at)
        on delete cascade
);

create index if not exists veto_portfolio_positions_owner_idx
    on private.veto_portfolio_positions (tenant_id, owner_subject, portfolio_id, observed_at desc);

revoke all on schema private from public;
revoke all on all tables in schema private from public;

comment on schema private is
    'Owner-scoped private VETO state. Never expose through public market evidence or unauthenticated MCP tools.';
comment on table private.veto_portfolios is
    'Authenticated portfolio snapshots keyed by tenant and owner subject.';
comment on table private.veto_portfolio_positions is
    'Positions belonging to the exact owner-scoped portfolio snapshot identified by observed_at.';

commit;
