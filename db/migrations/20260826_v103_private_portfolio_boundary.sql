begin;

create schema if not exists private;

create table if not exists private.veto_portfolios (
    portfolio_id text not null,
    tenant_id text not null,
    owner_subject text not null,
    source text not null,
    observed_at timestamptz not null,
    account_equity_usd numeric not null check (account_equity_usd > 0 and account_equity_usd::text <> 'NaN'),
    maximum_gross_leverage numeric not null default 1.5 check (maximum_gross_leverage > 0 and maximum_gross_leverage <= 100 and maximum_gross_leverage::text <> 'NaN'),
    maximum_asset_concentration numeric not null default 0.35 check (maximum_asset_concentration > 0 and maximum_asset_concentration <= 1 and maximum_asset_concentration::text <> 'NaN'),
    drawdown_budget_usd numeric null check (drawdown_budget_usd is null or (drawdown_budget_usd >= 0 and drawdown_budget_usd::text <> 'NaN')),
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
    signed_notional_usd numeric not null check (signed_notional_usd::text <> 'NaN'),
    factor_exposures jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    primary key (portfolio_id, tenant_id, owner_subject, observed_at, instrument_id),
    foreign key (portfolio_id, tenant_id, owner_subject, observed_at)
        references private.veto_portfolios (portfolio_id, tenant_id, owner_subject, observed_at)
        on delete cascade
);

create index if not exists veto_portfolio_positions_owner_idx
    on private.veto_portfolio_positions (tenant_id, owner_subject, portfolio_id, observed_at desc);

alter table private.veto_portfolios enable row level security;
alter table private.veto_portfolio_positions enable row level security;

revoke all on schema private from public;
revoke all on all tables in schema private from public;

do $$
begin
  if exists(select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on schema private from anon';
    execute 'revoke all on all tables in schema private from anon';
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    execute 'revoke all on schema private from authenticated';
    execute 'revoke all on all tables in schema private from authenticated';
  end if;
  if exists(select 1 from pg_roles where rolname='veto_runtime') then
    execute 'grant usage on schema private to veto_runtime';
    execute 'grant select, insert, update, delete on private.veto_portfolios to veto_runtime';
    execute 'grant select, insert, update, delete on private.veto_portfolio_positions to veto_runtime';
    if not exists (select 1 from pg_policies where schemaname='private' and tablename='veto_portfolios' and policyname='veto_runtime_portfolios_policy') then
      execute 'create policy veto_runtime_portfolios_policy on private.veto_portfolios for all to veto_runtime using (true) with check (true)';
    end if;
    if not exists (select 1 from pg_policies where schemaname='private' and tablename='veto_portfolio_positions' and policyname='veto_runtime_positions_policy') then
      execute 'create policy veto_runtime_positions_policy on private.veto_portfolio_positions for all to veto_runtime using (true) with check (true)';
    end if;
  end if;
end $$;

comment on schema private is
    'Owner-scoped private VETO state. Never expose through public market evidence or unauthenticated MCP tools.';
comment on table private.veto_portfolios is
    'Authenticated portfolio snapshots keyed by tenant and owner subject.';
comment on table private.veto_portfolio_positions is
    'Positions belonging to the exact owner-scoped portfolio snapshot identified by observed_at.';

commit;
