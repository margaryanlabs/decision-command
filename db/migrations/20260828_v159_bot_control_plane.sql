-- V159: multi-mode bot control plane.
--
-- This migration adds policy and audit state for Signal, Algorithmic Paper,
-- Execution Agent and Guarded Live. It does NOT add an exchange order transport,
-- trading credentials or withdrawal authority. Guarded Live is fail-closed by
-- default and remains locked until a later transport explicitly proves every gate.

create table if not exists veto.bot_control_state (
  singleton boolean primary key default true check (singleton),
  mode text not null default 'SIGNAL_ONLY' check (mode in (
    'SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE'
  )),
  kill_switch boolean not null default true,
  live_execution_enabled boolean not null default false,
  live_transport_available boolean not null default false,
  trading_adapter_count integer not null default 0 check (trading_adapter_count >= 0),
  live_arm_expires_at timestamptz,
  effective_state text not null default 'OBSERVE' check (effective_state in (
    'OBSERVE','READY','WAIT','BLOCKED','LOCKED'
  )),
  reasons text[] not null default '{}',
  control_version text not null default 'bot-control-v1',
  updated_at timestamptz not null default now(),
  updated_by text not null default 'migration'
);

insert into veto.bot_control_state(singleton)
values(true)
on conflict(singleton) do nothing;

create table if not exists veto.bot_cycle_events (
  cycle_id uuid primary key default gen_random_uuid(),
  symbol text not null,
  direction text check (direction in ('LONG','SHORT')),
  admission_event_ts timestamptz,
  admission_action text,
  admission_score numeric,
  admission_confidence numeric,
  mode text not null check (mode in (
    'SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE'
  )),
  effective_state text not null check (effective_state in (
    'OBSERVE','READY','WAIT','BLOCKED','LOCKED'
  )),
  signal text not null check (signal in ('LONG','SHORT','WAIT','VETO')),
  can_emit_signal boolean not null default false,
  can_paper_execute boolean not null default false,
  can_live_execute boolean not null default false,
  reasons text[] not null default '{}',
  control_version text not null default 'bot-control-v1',
  created_at timestamptz not null default now(),
  unique(symbol, direction, admission_event_ts, mode)
);

create index if not exists bot_cycle_events_created_idx
  on veto.bot_cycle_events(created_at desc);
create index if not exists bot_cycle_events_symbol_idx
  on veto.bot_cycle_events(symbol,created_at desc);

alter table veto.bot_control_state enable row level security;
alter table veto.bot_cycle_events enable row level security;
revoke all on veto.bot_control_state, veto.bot_cycle_events from public, anon, authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant select, insert, update on veto.bot_control_state to veto_intelligence_runtime;
    grant select, insert on veto.bot_cycle_events to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.bot_control_state;
    create policy runtime_all on veto.bot_control_state
      for all to veto_intelligence_runtime using (true) with check (true);
    drop policy if exists runtime_all on veto.bot_cycle_events;
    create policy runtime_all on veto.bot_cycle_events
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

-- Public surface contains policy state only. No credentials, account values,
-- order payloads or private portfolio data are exposed.
create table if not exists public.veto_bot_control_status (
  singleton boolean primary key default true check (singleton),
  mode text not null,
  kill_switch boolean not null,
  live_execution_enabled boolean not null,
  live_transport_available boolean not null,
  trading_adapter_count integer not null,
  live_arm_expires_at timestamptz,
  effective_state text not null,
  reasons text[] not null default '{}',
  control_version text not null,
  updated_at timestamptz not null
);

alter table public.veto_bot_control_status enable row level security;
revoke all on public.veto_bot_control_status from public, anon, authenticated;
grant select on public.veto_bot_control_status to anon, authenticated;
drop policy if exists veto_bot_control_status_read on public.veto_bot_control_status;
create policy veto_bot_control_status_read on public.veto_bot_control_status
  for select to anon, authenticated using (true);

create or replace function veto.sync_bot_control_status()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_bot_control_status(
    singleton,mode,kill_switch,live_execution_enabled,live_transport_available,
    trading_adapter_count,live_arm_expires_at,effective_state,reasons,control_version,updated_at
  ) values (
    true,new.mode,new.kill_switch,new.live_execution_enabled,new.live_transport_available,
    new.trading_adapter_count,new.live_arm_expires_at,new.effective_state,new.reasons,new.control_version,new.updated_at
  )
  on conflict(singleton) do update set
    mode=excluded.mode,
    kill_switch=excluded.kill_switch,
    live_execution_enabled=excluded.live_execution_enabled,
    live_transport_available=excluded.live_transport_available,
    trading_adapter_count=excluded.trading_adapter_count,
    live_arm_expires_at=excluded.live_arm_expires_at,
    effective_state=excluded.effective_state,
    reasons=excluded.reasons,
    control_version=excluded.control_version,
    updated_at=excluded.updated_at;
  return new;
end $$;

revoke all on function veto.sync_bot_control_status() from public, anon, authenticated;

drop trigger if exists trg_sync_bot_control_status on veto.bot_control_state;
create trigger trg_sync_bot_control_status
after insert or update on veto.bot_control_state
for each row execute function veto.sync_bot_control_status();

insert into public.veto_bot_control_status(
  singleton,mode,kill_switch,live_execution_enabled,live_transport_available,
  trading_adapter_count,live_arm_expires_at,effective_state,reasons,control_version,updated_at
)
select
  singleton,mode,kill_switch,live_execution_enabled,live_transport_available,
  trading_adapter_count,live_arm_expires_at,effective_state,reasons,control_version,updated_at
from veto.bot_control_state
where singleton=true
on conflict(singleton) do update set
  mode=excluded.mode,
  kill_switch=excluded.kill_switch,
  live_execution_enabled=excluded.live_execution_enabled,
  live_transport_available=excluded.live_transport_available,
  trading_adapter_count=excluded.trading_adapter_count,
  live_arm_expires_at=excluded.live_arm_expires_at,
  effective_state=excluded.effective_state,
  reasons=excluded.reasons,
  control_version=excluded.control_version,
  updated_at=excluded.updated_at;

comment on table veto.bot_control_state is
  'Server-authoritative VETO bot mode and fail-closed authority state. Guarded Live is disabled by default.';
comment on table veto.bot_cycle_events is
  'Auditable bot evaluation events. can_live_execute is evidence, not an order submission record.';
comment on table public.veto_bot_control_status is
  'Non-sensitive product read model for current bot authority and safety locks.';
