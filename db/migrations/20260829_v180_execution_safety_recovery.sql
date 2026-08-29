-- V180: execution-safety evidence and one-way persistent kill-switch trip.
--
-- Safety incidents may engage the existing V159 server-authoritative kill switch.
-- This migration deliberately provides NO function for clearing the kill switch.
-- Recovery/emergency-exit responses are evidence, never exchange order authority.

begin;

create table if not exists veto.execution_safety_incidents (
  incident_id uuid primary key default gen_random_uuid(),
  severity text not null check(severity in ('INFO','WARNING','CRITICAL')),
  response text not null check(response in (
    'CONTINUE','REDUCE_NEW_RISK','HALT_NEW_RISK',
    'ROLLBACK_TO_PAPER_REQUIRED','EMERGENCY_EXIT_REQUIRED'
  )),
  codes text[] not null default '{}',
  trip_kill_switch boolean not null default false,
  evidence jsonb not null default '{}'::jsonb,
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  methodology_version text not null default 'execution-safety-v2-non-executing',
  observed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists execution_safety_incidents_time_idx
  on veto.execution_safety_incidents(observed_at desc);
create index if not exists execution_safety_incidents_open_risk_idx
  on veto.execution_safety_incidents(trip_kill_switch,observed_at desc)
  where trip_kill_switch=true;

alter table veto.execution_safety_incidents enable row level security;
revoke all on veto.execution_safety_incidents from public,anon,authenticated;

create or replace function veto.trip_bot_kill_switch(
  p_code text,
  p_detail jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path=veto,public
as $$
declare
  v_code text := upper(trim(coalesce(p_code,'')));
begin
  if v_code = '' then
    raise exception 'kill switch trip requires a non-empty code';
  end if;

  insert into veto.execution_safety_incidents(
    severity,response,codes,trip_kill_switch,evidence,
    grants_execution_authority,methodology_version,observed_at
  ) values (
    'CRITICAL','HALT_NEW_RISK',array[v_code],true,
    coalesce(p_detail,'{}'::jsonb),false,'kill-switch-trip-v1',now()
  );

  update veto.bot_control_state
  set kill_switch=true,
      effective_state='BLOCKED',
      reasons=(
        select array(
          select distinct reason
          from unnest(coalesce(reasons,'{}'::text[]) || array['SAFETY:' || v_code]) as u(reason)
        )
      ),
      control_version='bot-control-v2:safety-trip',
      updated_at=now(),
      updated_by='execution-safety-trip'
  where singleton=true;

  if not found then
    raise exception 'bot_control_state singleton missing';
  end if;
end $$;

revoke all on function veto.trip_bot_kill_switch(text,jsonb) from public,anon,authenticated;

-- The dedicated runtime can append incident evidence and trip the switch, but this
-- migration intentionally creates no clear/reset function.
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.execution_safety_incidents to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.execution_safety_incidents;
    create policy runtime_all on veto.execution_safety_incidents
      for all to veto_intelligence_runtime using (true) with check (true);
    grant execute on function veto.trip_bot_kill_switch(text,jsonb) to veto_intelligence_runtime;
  end if;
end
$runtime_access$;

comment on table veto.execution_safety_incidents is
  'Append-only execution safety evidence. EMERGENCY_EXIT_REQUIRED is a recovery requirement, not an order command.';
comment on function veto.trip_bot_kill_switch(text,jsonb) is
  'One-way safety action: persist incident evidence and engage existing Bot Control kill switch. No corresponding clear function exists in V180.';

commit;
