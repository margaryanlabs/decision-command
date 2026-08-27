-- V153: Two-person remediation playbook rollback governance.
-- Rollback requires: signed APPROVE_ROLLBACK review -> ADMIN request -> different ADMIN approval -> explicit execution.
-- No step is automatic.

create table if not exists veto.remediation_playbook_rollback_requests (
  request_id uuid primary key default gen_random_uuid(),
  review_id uuid not null unique references veto.remediation_probation_reviews(review_id) on delete restrict,
  probation_id uuid not null unique references veto.remediation_promotion_probations(probation_id) on delete restrict,
  problem_class text not null,
  from_playbook_id text not null,
  to_playbook_id text not null,
  state text not null default 'PENDING_SECOND_APPROVAL' check(state in ('PENDING_SECOND_APPROVAL','APPROVED','EXECUTED','CANCELLED')),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  approved_by uuid,
  approved_at timestamptz,
  executed_by uuid,
  executed_at timestamptz,
  cancelled_by uuid,
  cancelled_at timestamptz,
  cancellation_reason text,
  evidence_snapshot jsonb not null,
  methodology_version text not null default 'remediation-rollback-v1',
  check(from_playbook_id <> to_playbook_id),
  check(approved_by is null or approved_by <> requested_by)
);

create index if not exists remediation_rollback_requests_state_idx
  on veto.remediation_playbook_rollback_requests(state,requested_at desc);

create unique index if not exists remediation_one_open_rollback_per_problem_idx
  on veto.remediation_playbook_rollback_requests(problem_class)
  where state in ('PENDING_SECOND_APPROVAL','APPROVED');

alter table veto.remediation_playbook_rollback_requests enable row level security;
revoke all on veto.remediation_playbook_rollback_requests from anon,authenticated;

create or replace function public.veto_admin_request_remediation_rollback(p_review_id uuid)
returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  r veto.remediation_probation_reviews%rowtype;
  p veto.remediation_promotion_probations%rowtype;
  request_id_value uuid;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into r from veto.remediation_probation_reviews where review_id=p_review_id;
  if not found then raise exception 'probation review not found'; end if;
  if r.decision <> 'APPROVE_ROLLBACK' then raise exception 'review does not approve rollback'; end if;

  select * into p from veto.remediation_promotion_probations where probation_id=r.probation_id;
  if not found then raise exception 'probation not found'; end if;
  if p.status <> 'ROLLBACK_REVIEW' then raise exception 'probation is not in rollback review'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.new_champion_id
      and x.role='CHAMPION' and x.enabled=true
  ) then raise exception 'new champion is no longer the active champion'; end if;
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.previous_champion_id
      and x.role='RETIRED' and x.enabled=false
  ) then raise exception 'previous champion is not available for rollback'; end if;

  insert into veto.remediation_playbook_rollback_requests(
    review_id,probation_id,problem_class,from_playbook_id,to_playbook_id,
    requested_by,evidence_snapshot
  ) values(
    r.review_id,p.probation_id,p.problem_class,p.new_champion_id,p.previous_champion_id,
    caller,r.evidence_snapshot
  ) returning request_id into request_id_value;

  return request_id_value;
end;
$$;

create or replace function public.veto_admin_approve_remediation_rollback(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  r veto.remediation_playbook_rollback_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into r from veto.remediation_playbook_rollback_requests where request_id=p_request_id for update;
  if not found then raise exception 'rollback request not found'; end if;
  if r.state <> 'PENDING_SECOND_APPROVAL' then raise exception 'rollback request is not awaiting approval'; end if;
  if r.requested_by=caller then raise exception 'second approval must come from a different ADMIN'; end if;
  if not exists(
    select 1 from veto.remediation_promotion_probations p
    where p.probation_id=r.probation_id and p.status='ROLLBACK_REVIEW'
  ) then raise exception 'probation rollback-review state changed after request creation'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=r.problem_class and x.playbook_id=r.from_playbook_id
      and x.role='CHAMPION' and x.enabled=true
  ) then raise exception 'active champion changed since rollback request creation'; end if;
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=r.problem_class and x.playbook_id=r.to_playbook_id
      and x.role='RETIRED' and x.enabled=false
  ) then raise exception 'rollback target changed since request creation'; end if;

  update veto.remediation_playbook_rollback_requests
    set state='APPROVED',approved_by=caller,approved_at=now()
    where request_id=p_request_id;

  return jsonb_build_object('request_id',p_request_id,'state','APPROVED','approved_by',caller,'automatic_execution',false);
end;
$$;

create or replace function public.veto_admin_execute_remediation_rollback(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  r veto.remediation_playbook_rollback_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into r from veto.remediation_playbook_rollback_requests where request_id=p_request_id for update;
  if not found then raise exception 'rollback request not found'; end if;
  if r.state <> 'APPROVED' then raise exception 'rollback request must be approved before execution'; end if;
  if r.approved_by is null or r.approved_by=r.requested_by then raise exception 'valid second approval is required'; end if;
  if caller not in (r.requested_by,r.approved_by) then raise exception 'execution must be performed by one of the two approving ADMINs'; end if;
  if not exists(
    select 1 from veto.remediation_promotion_probations p
    where p.probation_id=r.probation_id and p.status='ROLLBACK_REVIEW'
  ) then raise exception 'probation rollback-review state changed after approval'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=r.problem_class and x.playbook_id=r.from_playbook_id
      and x.role='CHAMPION' and x.enabled=true
  ) then raise exception 'active champion changed after rollback approval'; end if;
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=r.problem_class and x.playbook_id=r.to_playbook_id
      and x.role='RETIRED' and x.enabled=false
  ) then raise exception 'rollback target changed after approval'; end if;

  update veto.enterprise_remediation_policy_registry
    set role='RETIRED',enabled=false,updated_at=now()
    where problem_class=r.problem_class and playbook_id=r.from_playbook_id
      and role='CHAMPION' and enabled=true;

  update veto.enterprise_remediation_policy_registry
    set role='CHAMPION',enabled=true,updated_at=now()
    where problem_class=r.problem_class and playbook_id=r.to_playbook_id
      and role='RETIRED' and enabled=false;

  if not found then raise exception 'rollback target update failed'; end if;

  update veto.remediation_playbook_rollback_requests
    set state='EXECUTED',executed_by=caller,executed_at=now()
    where request_id=p_request_id;

  update veto.remediation_promotion_probations
    set status='ROLLED_BACK',completed_at=now()
    where probation_id=r.probation_id and status='ROLLBACK_REVIEW';

  if not found then raise exception 'probation state changed during rollback execution'; end if;

  return jsonb_build_object(
    'request_id',p_request_id,'state','EXECUTED','problem_class',r.problem_class,
    'failed_champion',r.from_playbook_id,'restored_champion',r.to_playbook_id,
    'executed_by',caller,'automatic_rollback',false
  );
end;
$$;

create or replace function public.veto_admin_cancel_remediation_rollback(p_request_id uuid,p_reason text)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); role_value text; r veto.remediation_playbook_rollback_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;
  if length(trim(coalesce(p_reason,'')))<12 then raise exception 'cancellation reason must be at least 12 characters'; end if;
  select * into r from veto.remediation_playbook_rollback_requests where request_id=p_request_id for update;
  if not found then raise exception 'rollback request not found'; end if;
  if r.state not in ('PENDING_SECOND_APPROVAL','APPROVED') then raise exception 'rollback request cannot be cancelled in current state'; end if;
  update veto.remediation_playbook_rollback_requests
    set state='CANCELLED',cancelled_by=caller,cancelled_at=now(),cancellation_reason=trim(p_reason)
    where request_id=p_request_id;
  return jsonb_build_object('request_id',p_request_id,'state','CANCELLED','cancelled_by',caller);
end;
$$;

create or replace function public.veto_operator_remediation_rollback_requests()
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
    'request_id',r.request_id,'review_id',r.review_id,'probation_id',r.probation_id,
    'problem_class',r.problem_class,'from_playbook_id',r.from_playbook_id,'to_playbook_id',r.to_playbook_id,
    'state',r.state,'requested_by',r.requested_by,'requested_at',r.requested_at,
    'approved_by',r.approved_by,'approved_at',r.approved_at,'executed_by',r.executed_by,'executed_at',r.executed_at,
    'cancelled_by',r.cancelled_by,'cancelled_at',r.cancelled_at,'cancellation_reason',r.cancellation_reason,
    'two_person_rule_satisfied',(r.approved_by is not null and r.approved_by<>r.requested_by),
    'automatic_rollback',false
  ) order by r.requested_at desc),'[]'::jsonb) into payload
  from veto.remediation_playbook_rollback_requests r;
  return payload;
end;
$$;

revoke all on function public.veto_admin_request_remediation_rollback(uuid) from public,anon;
revoke all on function public.veto_admin_approve_remediation_rollback(uuid) from public,anon;
revoke all on function public.veto_admin_execute_remediation_rollback(uuid) from public,anon;
revoke all on function public.veto_admin_cancel_remediation_rollback(uuid,text) from public,anon;
revoke all on function public.veto_operator_remediation_rollback_requests() from public,anon;
grant execute on function public.veto_admin_request_remediation_rollback(uuid) to authenticated;
grant execute on function public.veto_admin_approve_remediation_rollback(uuid) to authenticated;
grant execute on function public.veto_admin_execute_remediation_rollback(uuid) to authenticated;
grant execute on function public.veto_admin_cancel_remediation_rollback(uuid,text) to authenticated;
grant execute on function public.veto_operator_remediation_rollback_requests() to authenticated;

comment on table veto.remediation_playbook_rollback_requests is
  'Two-person ADMIN rollback transaction restoring the previous champion only after signed adverse probation evidence.';
