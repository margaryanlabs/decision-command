begin;

create schema if not exists private;

create table if not exists private.veto_provider_connections (
  connection_id text primary key,
  tenant_id text not null,
  owner_subject text not null,
  provider text not null,
  external_account_id text,
  credential_reference text not null,
  credential_version text not null,
  scopes text[] not null default '{}',
  read_only boolean not null default true,
  trading_enabled boolean not null default false,
  status text not null default 'PENDING',
  connected_at timestamptz not null default now(),
  last_refreshed_at timestamptz,
  last_sync_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  constraint veto_provider_connections_provider_check check (provider in ('BINANCE','BYBIT','OKX','COINBASE','DERIBIT','OTHER')),
  constraint veto_provider_connections_status_check check (status in ('PENDING','ACTIVE','DEGRADED','EXPIRED','REVOKED')),
  constraint veto_provider_connections_read_only_check check (read_only = true),
  constraint veto_provider_connections_trading_disabled_check check (trading_enabled = false),
  constraint veto_provider_connections_revoked_state_check check (revoked_at is null or status = 'REVOKED')
);

create index if not exists veto_provider_connections_owner_idx
  on private.veto_provider_connections(tenant_id, owner_subject, provider, status, connected_at desc);

create unique index if not exists veto_provider_connections_owner_account_uq
  on private.veto_provider_connections(tenant_id, owner_subject, provider, coalesce(external_account_id,''))
  where revoked_at is null;

alter table private.veto_provider_connections enable row level security;
revoke all on schema private from public;
revoke all on private.veto_provider_connections from public;

do $$
begin
  if exists(select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on private.veto_provider_connections from anon';
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    execute 'revoke all on private.veto_provider_connections from authenticated';
  end if;
  if exists(select 1 from pg_roles where rolname='veto_runtime') then
    execute 'grant usage on schema private to veto_runtime';
    execute 'grant select, insert, update, delete on private.veto_provider_connections to veto_runtime';
    if not exists (select 1 from pg_policies where schemaname='private' and tablename='veto_provider_connections' and policyname='veto_runtime_provider_connections_policy') then
      execute 'create policy veto_runtime_provider_connections_policy on private.veto_provider_connections for all to veto_runtime using (true) with check (true)';
    end if;
  end if;
end $$;

comment on table private.veto_provider_connections is
  'Owner-scoped read-only provider connections. New connections remain PENDING until trusted server-side permission verification succeeds.';

commit;
