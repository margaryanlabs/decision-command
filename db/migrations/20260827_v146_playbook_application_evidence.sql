-- V146: Explicit applied-playbook evidence for controlled remediation experiments.
-- Assignment is not evidence that a playbook was actually used. Experimental cases must record
-- the effective playbook applied by a human before resolution/outcome attribution.

create table if not exists veto.remediation_case_playbook_applications (
  application_id uuid primary key default gen_random_uuid(),
  case_id uuid not null references veto.enterprise_operator_cases(case_id) on delete cascade,
  assignment_id uuid references veto.remediation_experiment_assignments(assignment_id) on delete set null,
  playbook_id text not null,
  application_source text not null check(application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER','FORCED_CHAMPION','MANUAL')),
  applied_by uuid not null,
  applied_at timestamptz not null default now(),
  note text,
  methodology_version text not null default 'remediation-playbook-application-v1'
);

create unique index if not exists remediation_case_application_experiment_unique_idx
  on veto.remediation_case_playbook_applications(assignment_id)
  where assignment_id is not null;
create index if not exists remediation_case_application_case_idx
  on veto.remediation_case_playbook_applications(case_id,applied_at desc);

alter table veto.remediation_case_playbook_applications enable row level security;
revoke all on veto.remediation_case_playbook_applications from anon,authenticated;

create or replace function public.veto_operator_confirm_case_playbook_applied(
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
  o record;
  existing record;
  effective_playbook text;
  source text;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select a.assignment_id,a.case_id,a.assigned_arm,a.assigned_playbook_id,
         e.champion_playbook_id,e.challenger_playbook_id,e.state
    into a
  from veto.remediation_experiment_assignments a
  join veto.remediation_experiments e on e.experiment_id=a.experiment_id
  where a.assignment_id=p_assignment_id and a.case_id=p_case_id;
  if not found then raise exception 'experiment assignment not found for case'; end if;

  select * into existing from veto.remediation_case_playbook_applications where assignment_id=p_assignment_id;
  if found then
    return jsonb_build_object(
      'application_id',existing.application_id,'already_confirmed',true,'case_id',p_case_id,
      'assignment_id',p_assignment_id,'playbook_id',existing.playbook_id,
      'application_source',existing.application_source,'applied_by',existing.applied_by,'applied_at',existing.applied_at
    );
  end if;

  select * into o from veto.remediation_experiment_overrides where assignment_id=p_assignment_id;
  if found then
    effective_playbook:=o.effective_playbook_id;
    source:='FORCED_CHAMPION';
  elsif a.assigned_arm='CHALLENGER' then
    if not exists(select 1 from veto.remediation_experiment_acknowledgements x where x.assignment_id=p_assignment_id) then
      raise exception 'challenger acknowledgement required before confirming playbook application';
    end if;
    effective_playbook:=a.assigned_playbook_id;
    source:='EXPERIMENT_CHALLENGER';
  else
    effective_playbook:=a.assigned_playbook_id;
    source:='EXPERIMENT_CHAMPION';
  end if;

  insert into veto.remediation_case_playbook_applications(
    case_id,assignment_id,playbook_id,application_source,applied_by,note
  ) values(
    p_case_id,p_assignment_id,effective_playbook,source,caller,nullif(trim(coalesce(p_note,'')),'')
  ) returning * into existing;

  insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,to_value,note)
  values(p_case_id,caller,'PLAYBOOK_APPLIED',effective_playbook,coalesce(nullif(trim(coalesce(p_note,'')),''),source));

  return jsonb_build_object(
    'application_id',existing.application_id,'already_confirmed',false,'case_id',p_case_id,
    'assignment_id',p_assignment_id,'playbook_id',effective_playbook,'application_source',source,
    'applied_by',caller,'applied_at',existing.applied_at
  );
end;
$$;

-- Extend experiment exposure with actual application evidence.
create or replace function public.veto_operator_case_experiment_exposure(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'case_id',a.case_id,'assignment_id',a.assignment_id,'experiment_id',e.experiment_id,
    'problem_class',e.problem_class,'experiment_state',e.state,'rollout_pct',e.rollout_pct,
    'assigned_arm',a.assigned_arm,'assigned_playbook_id',a.assigned_playbook_id,
    'effective_arm',case when o.override_id is not null then 'CHAMPION' else a.assigned_arm end,
    'effective_playbook_id',coalesce(o.effective_playbook_id,a.assigned_playbook_id),
    'champion_playbook_id',e.champion_playbook_id,'challenger_playbook_id',e.challenger_playbook_id,
    'bucket',a.bucket,'eligibility_snapshot',a.eligibility_snapshot,'assigned_at',a.assigned_at,
    'acknowledged',ack.acknowledgement_id is not null,'acknowledged_by',ack.acknowledged_by,'acknowledged_at',ack.acknowledged_at,
    'forced_champion',o.override_id is not null,'override_id',o.override_id,'override_reason',o.reason,'overridden_by',o.overridden_by,'overridden_at',o.overridden_at,
    'application_confirmed',app.application_id is not null,'application_id',app.application_id,
    'applied_playbook_id',app.playbook_id,'application_source',app.application_source,'applied_by',app.applied_by,'applied_at',app.applied_at,
    'latest_guardrail',(
      select jsonb_build_object('state',g.state,'reason',g.reason,'champion_cases',g.champion_cases,'challenger_cases',g.challenger_cases,
        'challenger_regression_rate',g.challenger_regression_rate,'challenger_effectiveness_rate',g.challenger_effectiveness_rate,'observed_at',g.observed_at)
      from veto.remediation_experiment_guardrails g where g.experiment_id=e.experiment_id order by g.observed_at desc limit 1
    ),
    'operator_visibility_required',true,'automatic_case_mutation',false,'promotion_authority',false,
    'assignment_mutated',false,'global_champion_changed',false
  ) order by a.assigned_at desc),'[]'::jsonb) into payload
  from veto.remediation_experiment_assignments a
  join veto.remediation_experiments e on e.experiment_id=a.experiment_id
  join veto.enterprise_operator_cases c on c.case_id=a.case_id
  left join veto.remediation_experiment_acknowledgements ack on ack.assignment_id=a.assignment_id
  left join veto.remediation_experiment_overrides o on o.assignment_id=a.assignment_id
  left join veto.remediation_case_playbook_applications app on app.assignment_id=a.assignment_id
  where c.contract_id=p_contract_id;
  return payload;
end;
$$;

-- Experimental cases cannot resolve until the actually applied playbook is explicitly recorded.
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
  caller uuid := auth.uid(); allowed boolean; c veto.enterprise_operator_cases%rowtype; now_status text;
  challenger_assignment uuid; experiment_assignment uuid;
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
      from veto.remediation_experiment_assignments a where a.case_id=p_case_id and a.assigned_arm='CHALLENGER'
      order by a.assigned_at desc limit 1;
      if challenger_assignment is not null
         and not exists(select 1 from veto.remediation_experiment_overrides o where o.assignment_id=challenger_assignment)
         and not exists(select 1 from veto.remediation_experiment_acknowledgements x where x.assignment_id=challenger_assignment) then
        raise exception 'challenger experiment acknowledgement or champion fallback required before investigation';
      end if;
    end if;

    if p_status='RESOLVED' then
      select a.assignment_id into experiment_assignment
      from veto.remediation_experiment_assignments a where a.case_id=p_case_id order by a.assigned_at desc limit 1;
      if experiment_assignment is not null and not exists(
        select 1 from veto.remediation_case_playbook_applications app where app.assignment_id=experiment_assignment
      ) then
        raise exception 'applied playbook confirmation required before resolving experimental case';
      end if;
    end if;

    now_status:=p_status;
    update veto.enterprise_operator_cases set status=p_status,
      resolution_note=case when p_status='RESOLVED' then p_resolution_note when c.status='RESOLVED' then null else resolution_note end,
      resolved_at=case when p_status='RESOLVED' then now() else null end,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value,note)
    values(p_case_id,caller,case when p_status='RESOLVED' then 'RESOLVED' when c.status='RESOLVED' then 'REOPENED' else 'STATUS_CHANGED' end,c.status,p_status,coalesce(p_resolution_note,p_note));
  end if;

  if p_set_owner then
    update veto.enterprise_operator_cases set owner_user_id=p_owner_user_id,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value) values(p_case_id,caller,'OWNER_CHANGED',c.owner_user_id::text,p_owner_user_id::text);
  end if;
  if p_set_due_at then
    update veto.enterprise_operator_cases set due_at=p_due_at,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value) values(p_case_id,caller,'DUE_DATE_CHANGED',c.due_at::text,p_due_at::text);
  end if;
  if p_set_plan then
    update veto.enterprise_operator_cases set remediation_plan=p_remediation_plan,updated_at=now() where case_id=p_case_id;
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,note) values(p_case_id,caller,'PLAN_UPDATED',p_remediation_plan);
  end if;
  if length(trim(coalesce(p_note,'')))>0 and p_status is null then
    insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,note) values(p_case_id,caller,'NOTE_ADDED',p_note);
  end if;

  return jsonb_build_object('case_id',p_case_id,'status',now_status,'updated',true);
end;
$$;

revoke all on function public.veto_operator_confirm_case_playbook_applied(uuid,uuid,text) from public,anon;
grant execute on function public.veto_operator_confirm_case_playbook_applied(uuid,uuid,text) to authenticated;

comment on table veto.remediation_case_playbook_applications is
  'Human evidence of the remediation playbook actually applied to a case. Required for experimental outcome attribution.';
