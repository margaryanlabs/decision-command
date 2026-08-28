-- V158: Financial Intelligence Officer collection tasking.
-- Turns mission collection gaps into explicit, auditable next actions without
-- granting the intelligence layer any trade/execution authority.

create table if not exists veto.intelligence_collection_tasks (
  task_key uuid primary key,
  mission_id uuid not null references veto.intelligence_missions(mission_id) on delete cascade,
  requirement_id uuid not null references veto.intelligence_requirements(requirement_id) on delete cascade,
  assessment_id uuid references veto.intelligence_assessments(assessment_id) on delete set null,
  family text not null,
  task_kind text not null check (task_kind in ('UNBLOCK_SOURCE','FRESHEN','CORROBORATE','MONITOR')),
  state text not null check (state in ('OPEN','BLOCKED','SATISFIED','RETIRED')),
  objective text not null,
  reason text not null,
  priority numeric not null check (priority between 0 and 1),
  desired_independent_lineages integer not null check (desired_independent_lineages >= 1),
  current_independent_lineages integer not null check (current_independent_lineages >= 0),
  fresh_evidence_count integer not null check (fresh_evidence_count >= 0),
  first_created_at timestamptz not null default now(),
  last_evaluated_at timestamptz not null default now(),
  satisfied_at timestamptz,
  details jsonb not null default '{}'::jsonb
);

create index if not exists intelligence_collection_tasks_mission_state_idx
  on veto.intelligence_collection_tasks(mission_id,state,priority desc,last_evaluated_at desc);

alter table veto.intelligence_collection_tasks enable row level security;
revoke all on veto.intelligence_collection_tasks from anon,authenticated;

create or replace function public.veto_fio_collection_tasks(p_mission_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  payload jsonb;
begin
  if caller is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if not exists(
    select 1 from veto.intelligence_missions m
    where m.mission_id=p_mission_id and m.user_id=caller
  ) then raise exception 'MISSION_NOT_FOUND_OR_NOT_OWNED'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'task_key',t.task_key,
    'assessment_id',t.assessment_id,
    'requirement_id',t.requirement_id,
    'family',t.family,
    'task_kind',t.task_kind,
    'state',t.state,
    'objective',t.objective,
    'reason',t.reason,
    'priority',t.priority,
    'desired_independent_lineages',t.desired_independent_lineages,
    'current_independent_lineages',t.current_independent_lineages,
    'fresh_evidence_count',t.fresh_evidence_count,
    'first_created_at',t.first_created_at,
    'last_evaluated_at',t.last_evaluated_at,
    'satisfied_at',t.satisfied_at
  ) order by
    case t.state when 'BLOCKED' then 0 when 'OPEN' then 1 when 'SATISFIED' then 2 else 3 end,
    t.priority desc,t.family), '[]'::jsonb)
  into payload
  from veto.intelligence_collection_tasks t
  where t.mission_id=p_mission_id and t.state<>'RETIRED';

  return payload;
end;
$$;

revoke all on function public.veto_fio_collection_tasks(uuid) from public,anon;
grant execute on function public.veto_fio_collection_tasks(uuid) to authenticated;

comment on table veto.intelligence_collection_tasks is
  'FIO collection-management ledger: unblock missing sources, freshen stale data, request independent corroboration, or monitor satisfied collection objectives.';
comment on function public.veto_fio_collection_tasks(uuid) is
  'Owner-scoped read-only FIO collection tasking. Tasks guide evidence collection and never authorize a trade.';
