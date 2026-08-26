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
  status text not null default 'ACTIVE',
  connected_at timestamptz not null default now(),
  last_refreshed_at timestamptz,
  last_sync_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  constraint veto_provider_connections_provider_check check (provider in ('BINANCE','BYBIT','OKX','COINBASE','DERIBIT','OTHER')),
  constraint veto_provider_connections_status_check check (status in ('ACTIVE','DEGRADED','EXPIRED','REVOKED')),
  constraint veto_provider_connections_read_only_check check (read_only = true),
  constraint veto_provider_connections_trading_disabled_check check (trading_enabled = false)
);

create index if not exists veto_provider_connections_owner_idx
  on private.veto_provider_connections(tenant_id, owner_subject, provider, status, connected_at desc);

create unique index if not exists veto_provider_connections_owner_account_uq
  on private.veto_provider_connections(tenant_id, owner_subject, provider, coalesce(external_account_id,''))
  where revoked_at is null;

revoke all on schema private from public;
revoke all on private.veto_provider_connections from public;

commit;
