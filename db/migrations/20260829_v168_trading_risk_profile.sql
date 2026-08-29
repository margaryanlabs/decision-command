-- V168: bounded trading risk profile as a second control-plane axis.
--
-- Bot mode answers HOW VETO may act (signal/paper/agent/live).
-- Risk profile answers HOW MUCH bounded risk the same fail-closed gates may allow.
-- AGGRESSIVE never grants live authority and cannot disable Safety, Admission,
-- Portfolio, Stress, Reconciliation or Kill Switch gates.

begin;

alter table veto.bot_control_state
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

alter table public.veto_bot_control_status
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

alter table veto.bot_cycle_events
  add column if not exists risk_profile text not null default 'STANDARD'
    check (risk_profile in ('STANDARD','AGGRESSIVE'));

-- Rebuild the non-sensitive read-model sync so the browser can display the
-- actual server profile. No mutation privilege is granted to anon/authenticated.
create or replace function veto.sync_bot_control_status()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_bot_control_status(
    singleton,mode,risk_profile,kill_switch,live_execution_enabled,live_transport_available,
    trading_adapter_count,live_arm_expires_at,effective_state,reasons,control_version,updated_at
  ) values (
    true,new.mode,new.risk_profile,new.kill_switch,new.live_execution_enabled,new.live_transport_available,
    new.trading_adapter_count,new.live_arm_expires_at,new.effective_state,new.reasons,new.control_version,new.updated_at
  )
  on conflict(singleton) do update set
    mode=excluded.mode,
    risk_profile=excluded.risk_profile,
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

revoke all on function veto.sync_bot_control_status() from public,anon,authenticated;

-- Force the existing singleton through the read-model function after the schema
-- change without changing mode, kill switch or live authority.
update veto.bot_control_state
set updated_at=updated_at
where singleton=true;

comment on column veto.bot_control_state.risk_profile is
  'Server-authoritative bounded risk appetite: STANDARD or AGGRESSIVE. Never an execution-authority grant.';
comment on column public.veto_bot_control_status.risk_profile is
  'Read-only public projection of the active server risk profile.';
comment on column veto.bot_cycle_events.risk_profile is
  'Risk profile evaluated for this bot-control audit cycle.';

commit;
