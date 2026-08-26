begin;

create table if not exists private.veto_provider_onboarding_sessions (
  session_hash text primary key,
  tenant_id text not null,
  owner_subject text not null,
  provider text not null check (provider in ('BINANCE','BYBIT','OKX','COINBASE','DERIBIT')),
  consumed_at timestamptz not null default now(),
  connection_id text null,
  outcome text null,
  created_at timestamptz not null default now()
);

create index if not exists idx_veto_provider_onboarding_owner
  on private.veto_provider_onboarding_sessions(tenant_id, owner_subject, consumed_at desc);

revoke all on private.veto_provider_onboarding_sessions from public;

commit;
