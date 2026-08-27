-- V144: Explicit operator acknowledgement for challenger remediation assignments.
-- A challenger case cannot leave OPEN until a human operator has acknowledged the experiment exposure.
-- Acknowledgement is audit-only: it does not mutate the assignment, playbook, contract, or champion registry.

create table if not exists veto.remediation_experiment_acknowledgements (
  acknowledgement_id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references veto.remediation_experiment_assignments(assignment_id) on delete cascade,
  case_id uuid not null references veto.enterprise_operator_cases(case_id) on delete cascade,
  acknowledged_by uuid not null,
  acknowledged_at timestamptz not null default now(),
  note text,
  methodology_version text not null default 'remediation-experiment-ack-v1',
  unique(assignment_id)
);

create index if not exists remediation_experiment_ack_case_idx
  on veto.remediation_experiment_acknowledgements(case_id,acknowledged_at desc);

alter table veto.remediation_experiment_acknowledgements enable row level security;
revoke all on veto.remediation_experiment_acknowledgements from anon,authenticated;

create or replace function public.veto_operator_acknowledge_case_experiment(
  p_case_id uuid,
  p_assignment_id uuid,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  allowed boolean;
  a record;
  existing record;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select a.assignment_id,a.case_id,a.assigned_arm,a.assigned_playbook_id,e.experiment_id,e.state
    into a
  from veto.remediation_experiment_assignments a
  join veto.remediation_experiments e on e.experiment_id=a.experiment_id
  where a.assignment_id=p_assignment_id and a.case_id=p_case_id;
  if not found then raise exception 'experiment assignment not found for case'; end if;
  if a.assigned_arm <> 'CHALLENGER' then raise exception 'acknowledgement is required only for challenger assignments'; end if;

  select * into existing from veto.remediation_experiment_acknowledgements where assignment_id=p_assignment_id;
  if found then
    return jsonb_build_object(
      'acknowledged',true,'assignment_id',p_assignment_id,'case_id',p_case_id,
      'acknowledged_by',existing.acknowledged_by,'acknowledged_at',existing.acknowledged_at,
      'already_acknowledged',true,'automatic_case_mutation',false
    );
  end if;

  insert into veto.remediation_experiment_acknowledgements(assignment_id,case_id,acknowledged_by,note)
  values(p_assignment_id,p_case_id,caller,nullif(trim(coalesce(p_note,'')),''));

  return jsonb_build_object(
    'acknowledged',true,'assignment_id',p_assignment_id,'case_id',p_case_id,
    'acknowledged_by',caller,'acknowledged_at',now(),
    'already_acknowledged',false,'automatic_case_mutation',false
  );
end;
$$;

-- Extend the exposure read model with acknowledgement evidence.
create or replace function public.veto_operator_case_experiment_exposure(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  allowed boolean;
  payload jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'case_id',a.case_id,
    'assignment_id',a.assignment_id,
    'experiment_id',e.experiment_id,
    'problem_class',e.problem_class,
    'experiment_state',e.state,
    'rollout_pct',e.rollout_pct,
    'assigned_arm',a.assigned_arm,
    'assigned_playbook_id',a.assigned_playbook_id,
    'champion_playbook_id',e.champion_playbook_id,
    'challenger_playbook_id',e.challenger_playbook_id,
    'bucket',a.bucket,
    'eligibility_snapshot',a.eligibility_snapshot,
    'assigned_at',a.assigned_at,
    'acknowledged',ack.acknowledgement_id is not null,
    'acknowledged_by',ack.acknowledged_by,
    'acknowledged_at',ack.acknowledged_at,
    'latest_guardrail',(
      select jsonb_build_object(
        'state',g.state,'reason',g.reason,'champion_cases',g.champion_cases,
        'challenger_cases',g.challenger_cases,'challenger_regression_rate',g.challenger_regression_rate,
        'challenger_effectiveness_rate',g.challenger_effectiveness_rate,'observed_at',g.observed_at
      )
      from veto.remediation_experiment_guardrails g
      where g.experiment_id=e.experiment_id
      order by g.observed_at desc limit 1
    ),
    'operator_visibility_required',true,
    'automatic_case_mutation',false,
    'promotion_authority',false
  ) order by a.assigned_at desc),'[]'::jsonb)
  into payload
  from veto.remediation_experiment_assignments a
  join veto.remediation_experiments e on e.experiment_id=a.experiment_id
  join veto.enterprise_operator_cases c on c.case_id=a.case_id
  left join veto.remediation_experiment_acknowledgements ack on ack.assignment_id=a.assignment_id
  where c.contract_id=p_contract_id;
  return payload;
end;
$$;

-- Recreate the case update RPC with a server-side challenger acknowledgement gate.
create or replace function public.veto_operator_update_case(
  p_case_id uuid,
  p_status text default null,
  p_owner_user_id uuid default null,
  p_set_owner boolean default false,
  p_due_at timestamptz default null,
  p_set_due_at boolean default false,
  p_remediation_plan text default null,
  p_set_plan boolean default false,
  p_note text default null,
  p_resolution_note text default null
) returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid := auth.uid();
  allowed boolean;
  c veto.enterprise_operator_cases%rowtype;
  now_status text;
  challenger_assignment uuid;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  select * into c from veto.enterprise_operator_cases where case_id=p_case_id for update;
  if not found then raise exception 'case not found'; end if;
  now_status:=c.status;

  if p_status is not null then
    if p_status not in ('OPEN','INVESTIGATING','ACTION_REQUIRED','RESOLVED') then raise exception 'invalid status'; end if;
    if c.status='OPEN' and p_status <> 'INVESTIGATING' then raise exception 'case must be investigated before further transition'; end if;
    if c.status='INVESTIGATING' and p_status not in ('ACTION_REQUIRED','RESOLVED','OPEN') then raise exception 'invalid transition'; end if;
    if c.status='ACTION_REQUIRED' and p_status not in ('INVESTIGATING','RESOLVED') then raise exception 'invalid transition'; end if;
    if c.status='RESOLVED' and p_status not in ('OPEN','INVESTIGATING') then raise exception 'invalid transition'; end if;
    if p_status='RESOLVED' and length(trim(coalesce(p_resolution_note,'')))=0 then raise exception 'resolution note required'; end if;

    if c.status='OPEN' and p_status='INVESTIGATING' then
      select a.assignment_id into challenger_assignment
      from veto.remediation_experiment_assignments a
      where a.case_id=p_case_id and a.assigned_arm='CHALLENGER'
      order by a.assigned_at desc limit 1;
      if challenger_assignment is not null and not exists(
        select 1 from veto.remediation_experiment_acknowledgements x
        where x.assignment_id=challenger_assignment
      ) then
        raise exception 'challenger experiment acknowledgement required before investigation';
      end if;
    end if;

    now_status:=p_status;
    update veto.enterprise_operator_cases
       set status=p_status,
           resolution_note=case when p_status='RESOLVED' then p_resolution_note when c.status='RESOLVED' then null else resolution_note end,
           resolved_at=case when p_status='RESOLVED' then now() else null end,
           updated_at=now()
     where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value,note)
    values(p_case_id,caller,case when p_status='RESOLVED' then 'RESOLVED' when c.status='RESOLVED' then 'REOPENED' else 'STATUS_CHANGED' end,c.status,p_status,coalesce(p_resolution_note,p_note));
  end if;

  if p_set_owner then
    update veto.enterprise_operator_cases set owner_user_id=p_owner_user_id,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value)
    values(p_case_id,caller,'OWNER_CHANGED',c.owner_user_id::text,p_owner_user_id::text);
  end if;

  if p_set_due_at then
    update veto.enterprise_operator_cases set due_at=p_due_at,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value)
    values(p_case_id,caller,'DUE_DATE_CHANGED',c.due_at::text,p_due_at::text);
  end if;

  if p_set_plan then
    update veto.enterprise_operator_cases set remediation_plan=p_remediation_plan,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,note)
    values(p_case_id,caller,'PLAN_UPDATED',p_remediation_plan);
  end if;

  if length(trim(coalesce(p_note,'')))>0 and p_status is null then
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,note)
    values(p_case_id,caller,'NOTE_ADDED',p_note);
  end if;

  return jsonb_build_object('case_id',p_case_id,'status',now_status,'updated',true);
end;
$$;

revoke all on function public.veto_operator_acknowledge_case_experiment(uuid,uuid,text) from public,anon;
grant execute on function public.veto_operator_acknowledge_case_experiment(uuid,uuid,text) to authenticated;

comment on table veto.remediation_experiment_acknowledgements is
  'Immutable human acknowledgement that a challenger assignment was visible before investigation began.';
