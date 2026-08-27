-- V133: Operator-only RPC surface for case management.

create or replace function public.veto_operator_create_case(
  p_contract_id uuid,
  p_severity text,
  p_title text,
  p_description text default null,
  p_source_type text default 'MANUAL',
  p_source_reference text default null,
  p_due_at timestamptz default null,
  p_remediation_plan text default null,
  p_owner_user_id uuid default null
) returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid := auth.uid();
  allowed boolean;
  new_case uuid;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  if p_severity not in ('LOW','MEDIUM','HIGH','CRITICAL') then raise exception 'invalid severity'; end if;
  if p_source_type not in ('MANUAL','CUSTOMER_HEALTH','SLA_BREACH','RENEWAL_RISK','ENTITLEMENT','VALUE_EVIDENCE') then raise exception 'invalid source_type'; end if;
  if length(trim(coalesce(p_title,'')))=0 then raise exception 'title required'; end if;
  if not exists(select 1 from veto.enterprise_contracts where contract_id=p_contract_id) then raise exception 'contract not found'; end if;

  insert into veto.enterprise_operator_cases(contract_id,created_by,owner_user_id,severity,title,description,source_type,source_reference,due_at,remediation_plan)
  values(p_contract_id,caller,p_owner_user_id,p_severity,trim(p_title),p_description,p_source_type,p_source_reference,p_due_at,p_remediation_plan)
  returning case_id into new_case;

  insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,to_value,note)
  values(new_case,caller,'CREATED','OPEN',p_description);
  return new_case;
end;
$$;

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

create or replace function public.veto_operator_cases(p_contract_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'case_id',c.case_id,'contract_id',c.contract_id,'organization_name',ec.organization_name,'owner_user_id',c.owner_user_id,
    'severity',c.severity,'status',c.status,'title',c.title,'description',c.description,'source_type',c.source_type,'source_reference',c.source_reference,
    'due_at',c.due_at,'remediation_plan',c.remediation_plan,'resolution_note',c.resolution_note,'resolved_at',c.resolved_at,
    'created_at',c.created_at,'updated_at',c.updated_at,
    'events',(select coalesce(jsonb_agg(jsonb_build_object('event_type',e.event_type,'actor_user_id',e.actor_user_id,'from_value',e.from_value,'to_value',e.to_value,'note',e.note,'occurred_at',e.occurred_at) order by e.occurred_at desc),'[]'::jsonb) from veto.enterprise_operator_case_events e where e.case_id=c.case_id)
  ) order by case when c.status='RESOLVED' then 1 else 0 end, case c.severity when 'CRITICAL' then 4 when 'HIGH' then 3 when 'MEDIUM' then 2 else 1 end desc, c.updated_at desc),'[]'::jsonb) into payload
  from veto.enterprise_operator_cases c join veto.enterprise_contracts ec on ec.contract_id=c.contract_id
  where p_contract_id is null or c.contract_id=p_contract_id;
  return payload;
end;
$$;

revoke all on function public.veto_operator_create_case(uuid,text,text,text,text,text,timestamptz,text,uuid) from public,anon;
revoke all on function public.veto_operator_update_case(uuid,text,uuid,boolean,timestamptz,boolean,text,boolean,text,text) from public,anon;
revoke all on function public.veto_operator_cases(uuid) from public,anon;
grant execute on function public.veto_operator_create_case(uuid,text,text,text,text,text,timestamptz,text,uuid) to authenticated;
grant execute on function public.veto_operator_update_case(uuid,text,uuid,boolean,timestamptz,boolean,text,boolean,text,text) to authenticated;
grant execute on function public.veto_operator_cases(uuid) to authenticated;
