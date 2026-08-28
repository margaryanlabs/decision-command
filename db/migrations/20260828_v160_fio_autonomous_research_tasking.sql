-- V160: Extend the existing FIO collection-tasking ledger with higher-order
-- autonomous research actions. This deliberately does NOT create a parallel
-- queue and grants no trade/execution authority.

alter table veto.intelligence_collection_tasks
  alter column requirement_id drop not null;

alter table veto.intelligence_collection_tasks
  drop constraint if exists intelligence_collection_tasks_task_kind_check;

alter table veto.intelligence_collection_tasks
  add constraint intelligence_collection_tasks_task_kind_check
  check (task_kind in (
    'UNBLOCK_SOURCE','FRESHEN','CORROBORATE','MONITOR',
    'RESOLVE_CONTRADICTION','DISCRIMINATE_HYPOTHESES','RED_TEAM',
    'SOURCE_DIVERSIFICATION','INVESTIGATE_ANOMALY'
  ));

alter table veto.intelligence_collection_tasks
  add column if not exists task_origin text not null default 'COLLECTION'
    check (task_origin in ('COLLECTION','AUTONOMOUS_RESEARCH')),
  add column if not exists research_version text,
  add column if not exists stop_condition text;

create index if not exists intelligence_collection_tasks_origin_state_idx
  on veto.intelligence_collection_tasks(mission_id,task_origin,state,priority desc,last_evaluated_at desc);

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
    'task_origin',t.task_origin,
    'research_version',t.research_version,
    'objective',t.objective,
    'reason',t.reason,
    'stop_condition',t.stop_condition,
    'priority',t.priority,
    'desired_independent_lineages',t.desired_independent_lineages,
    'current_independent_lineages',t.current_independent_lineages,
    'fresh_evidence_count',t.fresh_evidence_count,
    'first_created_at',t.first_created_at,
    'last_evaluated_at',t.last_evaluated_at,
    'satisfied_at',t.satisfied_at,
    'details',t.details
  ) order by
    case t.state when 'BLOCKED' then 0 when 'OPEN' then 1 when 'SATISFIED' then 2 else 3 end,
    t.priority desc,t.task_origin,t.family,t.task_kind), '[]'::jsonb)
  into payload
  from veto.intelligence_collection_tasks t
  where t.mission_id=p_mission_id and t.state<>'RETIRED';

  return payload;
end;
$$;

revoke all on function public.veto_fio_collection_tasks(uuid) from public,anon;
grant execute on function public.veto_fio_collection_tasks(uuid) to authenticated;

comment on column veto.intelligence_collection_tasks.task_origin is
  'COLLECTION for PIR gap management or AUTONOMOUS_RESEARCH for higher-order FIO investigation tasking.';
comment on column veto.intelligence_collection_tasks.stop_condition is
  'Explicit evidence condition that ends an autonomous research task; never an execution authorization.';
