begin;

create table if not exists private.veto_provider_onboarding_sessions (
  session_hash text primary key,
  tenant_id text not null,
  owner_subject text not null,
  provider text not null check (provider in ('BINANCE','BYBIT','OKX','COINBASE','DERIBIT')),
  consumed_at timestamptz not null default now(),
  connection_id text null,
  outcome text null,
  created_at timestamptz not null default now(),
  constraint veto_provider_onboarding_hash_check check (length(session_hash) >= 32),
  constraint veto_provider_onboarding_outcome_check check (outcome is null or outcome in ('PENDING','ACTIVE','DEGRADED','EXPIRED','REVOKED','REJECTED','FAILED'))
);

create index if not exists idx_veto_provider_onboarding_owner
  on private.veto_provider_onboarding_sessions(tenant_id, owner_subject, consumed_at desc);

alter table private.veto_provider_onboarding_sessions enable row level security;
revoke all on private.veto_provider_onboarding_sessions from public;

do $$
begin
  if exists(select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on private.veto_provider_onboarding_sessions from anon';
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    execute 'revoke all on private.veto_provider_onboarding_sessions from authenticated';
  end if;
  if exists(select 1 from pg_roles where rolname='veto_runtime') then
    execute 'grant usage on schema private to veto_runtime';
    execute 'grant select, insert, update, delete on private.veto_provider_onboarding_sessions to veto_runtime';
    if not exists (select 1 from pg_policies where schemaname='private' and tablename='veto_provider_onboarding_sessions' and policyname='veto_runtime_onboarding_sessions_policy') then
      execute 'create policy veto_runtime_onboarding_sessions_policy on private.veto_provider_onboarding_sessions for all to veto_runtime using (true) with check (true)';
    end if;
  end if;
end $$;

comment on table private.veto_provider_onboarding_sessions is
  'One-time hashed provider onboarding session consumptions. Never stores provider API credentials or raw onboarding tokens.';

commit;
