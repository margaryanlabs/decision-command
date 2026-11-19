-- Dedicated HELIX execution database. Never use the Research or Charts DSN.
begin;
create schema helix_execution;
revoke all on schema helix_execution from public;

create table helix_execution.spot_mandates (
  account_id uuid primary key,
  symbol text not null check (symbol in ('BTCUSDT','ETHUSDT')),
  strategy_version text not null check (strategy_version ~ '^[A-Za-z0-9._-]{1,80}$'),
  release_evidence text not null check (release_evidence ~ '^[a-f0-9]{64}$'),
  state text not null check (state in ('shadow','active','halted')),
  owner_approved_at timestamptz,
  expires_at timestamptz not null,
  quantity numeric(20,8) not null check (quantity>0),
  price_tick numeric(20,8) not null check (price_tick>0),
  max_order_usd numeric(20,8) not null check (max_order_usd>0),
  spread_limit_bps numeric(10,4) not null check (spread_limit_bps>0 and spread_limit_bps<=100),
  check (state<>'active' or (owner_approved_at is not null and owner_approved_at<expires_at))
);

create table helix_execution.spot_decisions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references helix_execution.spot_mandates,
  available_bar_ms bigint not null,
  observed_at timestamptz not null default clock_timestamp(),
  strategy_version text not null,
  release_evidence text not null,
  verdict text not null check (verdict in ('WAIT','CANDIDATE')),
  reason text not null,
  disposition text not null check (disposition in ('observed','dispatch_claimed','known','reconcile')),
  order_spec jsonb,
  result_code text,
  unique(account_id,available_bar_ms),
  check ((verdict='CANDIDATE')=(order_spec is not null))
);
create index helix_ambiguous_dispatch on helix_execution.spot_decisions(account_id)
  where disposition in ('dispatch_claimed','reconcile');

do $roles$ begin
 if not exists (select 1 from pg_roles where rolname='veto_helix_worker') then
   create role veto_helix_worker nologin;
 end if;
end $roles$;
grant usage on schema helix_execution to veto_helix_worker;
grant select on helix_execution.spot_mandates to veto_helix_worker;
create function helix_execution.lock_spot_mandate(p_account uuid)
returns setof helix_execution.spot_mandates
language sql security definer set search_path=pg_catalog,helix_execution
as $lock$
  select * from helix_execution.spot_mandates where account_id=p_account for update
$lock$;
revoke all on function helix_execution.lock_spot_mandate(uuid) from public;
grant execute on function helix_execution.lock_spot_mandate(uuid) to veto_helix_worker;
grant select, insert on helix_execution.spot_decisions to veto_helix_worker;
grant update(disposition,result_code) on helix_execution.spot_decisions to veto_helix_worker;
commit;
