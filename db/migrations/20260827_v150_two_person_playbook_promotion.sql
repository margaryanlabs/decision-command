-- V150: Two-person remediation playbook promotion governance.
-- Promotion requires: signed APPROVE_PROMOTION review -> ADMIN request -> different ADMIN approval -> explicit execution.
-- No step is automatic.

create table if not exists veto.remediation_playbook_promotion_requests (
  request_id uuid primary key default gen_random_uuid(),
  review_id uuid not null unique references veto.remediation_experiment_reviews(review_id) on delete restrict,
  experiment_id uuid not null references veto.remediation_experiments(experiment_id) on delete restrict,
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
  methodology_version text not null default 'remediation-promotion-v1',
  check(from_playbook_id <> to_playbook_id),
  check(approved_by is null or approved_by <> requested_by)
);

create index if not exists remediation_promotion_requests_state_idx
  on veto.remediation_playbook_promotion_requests(state,requested_at desc);

create unique index if not exists remediation_one_open_promotion_per_problem_idx
  on veto.remediation_playbook_promotion_requests(problem_class)
  where state in ('PENDING_SECOND_APPROVAL','APPROVED');

alter table veto.remediation_playbook_promotion_requests enable row level security;
revoke all on veto.remediation_playbook_promotion_requests from anon,authenticated;

create or replace function public.veto_admin_request_remediation_promotion(p_review_id uuid)
returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  r veto.remediation_experiment_reviews%rowtype;
  e veto.remediation_experiments%rowtype;
  request_id_value uuid;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into r from veto.remediation_experiment_reviews where review_id=p_review_id;
  if not found then raise exception 'review not found'; end if;
  if r.decision <> 'APPROVE_PROMOTION' then raise exception 'review does not approve promotion'; end if;

  select * into e from veto.remediation_experiments where experiment_id=r.experiment_id;
  if not found then raise exception 'experiment not found'; end if;
  if e.state='RUNNING' then raise exception 'running experiment cannot be promoted'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry p
    where p.problem_class=e.problem_class and p.playbook_id=e.champion_playbook_id
      and p.role='CHAMPION' and p.enabled=true
  ) then raise exception 'reviewed champion is no longer the active champion'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry p
    where p.problem_class=e.problem_class and p.playbook_id=e.challenger_playbook_id
      and p.role='CHALLENGER' and p.enabled=true
  ) then raise exception 'reviewed challenger is not an enabled challenger'; end if;

  insert into veto.remediation_playbook_promotion_requests(
    review_id,experiment_id,problem_class,from_playbook_id,to_playbook_id,
    requested_by,evidence_snapshot
  ) values(
    r.review_id,r.experiment_id,e.problem_class,e.champion_playbook_id,e.challenger_playbook_id,
    caller,r.evidence_snapshot
  ) returning request_id into request_id_value;

  return request_id_value;
end;
$$;

create or replace function public.veto_admin_approve_remediation_promotion(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  p veto.remediation_playbook_promotion_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into p from veto.remediation_playbook_promotion_requests where request_id=p_request_id for update;
  if not found then raise exception 'promotion request not found'; end if;
  if p.state <> 'PENDING_SECOND_APPROVAL' then raise exception 'promotion request is not awaiting approval'; end if;
  if p.requested_by=caller then raise exception 'second approval must come from a different ADMIN'; end if;

  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.from_playbook_id
      and x.role='CHAMPION' and x.enabled=true
  ) then raise exception 'active champion changed since request creation'; end if;
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.to_playbook_id
      and x.role='CHALLENGER' and x.enabled=true
  ) then raise exception 'challenger is no longer eligible for promotion'; end if;

  update veto.remediation_playbook_promotion_requests
  set state='APPROVED',approved_by=caller,approved_at=now()
  where request_id=p_request_id;

  return jsonb_build_object('request_id',p_request_id,'state','APPROVED','approved_by',caller,'automatic_execution',false);
end;
$$;

create or replace function public.veto_admin_execute_remediation_promotion(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  p veto.remediation_playbook_promotion_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;

  select * into p from veto.remediation_playbook_promotion_requests where request_id=p_request_id for update;
  if not found then raise exception 'promotion request not found'; end if;
  if p.state <> 'APPROVED' then raise exception 'promotion request must be approved before execution'; end if;
  if p.approved_by is null or p.approved_by=p.requested_by then raise exception 'valid second approval is required'; end if;
  if caller not in (p.requested_by,p.approved_by) then raise exception 'execution must be performed by one of the two approving ADMINs'; end if;

  -- Re-check production registry immediately before the transaction.
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.from_playbook_id
      and x.role='CHAMPION' and x.enabled=true
  ) then raise exception 'active champion changed after approval'; end if;
  if not exists(
    select 1 from veto.enterprise_remediation_policy_registry x
    where x.problem_class=p.problem_class and x.playbook_id=p.to_playbook_id
      and x.role='CHALLENGER' and x.enabled=true
  ) then raise exception 'challenger changed after approval'; end if;

  -- Disable old champion first to satisfy the one-enabled-champion unique index,
  -- then promote challenger and retain the old policy as RETIRED evidence.
  update veto.enterprise_remediation_policy_registry
    set role='RETIRED',enabled=false,updated_at=now()
    where problem_class=p.problem_class and playbook_id=p.from_playbook_id
      and role='CHAMPION' and enabled=true;

  update veto.enterprise_remediation_policy_registry
    set role='CHAMPION',enabled=true,updated_at=now()
    where problem_class=p.problem_class and playbook_id=p.to_playbook_id
      and role='CHALLENGER' and enabled=true;

  if not found then raise exception 'challenger promotion update failed'; end if;

  update veto.remediation_playbook_promotion_requests
    set state='EXECUTED',executed_by=caller,executed_at=now()
    where request_id=p_request_id;

  return jsonb_build_object(
    'request_id',p_request_id,'state','EXECUTED','problem_class',p.problem_class,
    'previous_champion',p.from_playbook_id,'new_champion',p.to_playbook_id,
    'executed_by',caller,'automatic_promotion',false
  );
end;
$$;

create or replace function public.veto_admin_cancel_remediation_promotion(p_request_id uuid,p_reason text)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); role_value text; p veto.remediation_playbook_promotion_requests%rowtype;
begin
  select u.role into role_value from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;
  if length(trim(coalesce(p_reason,'')))<12 then raise exception 'cancellation reason must be at least 12 characters'; end if;
  select * into p from veto.remediation_playbook_promotion_requests where request_id=p_request_id for update;
  if not found then raise exception 'promotion request not found'; end if;
  if p.state not in ('PENDING_SECOND_APPROVAL','APPROVED') then raise exception 'promotion request cannot be cancelled in current state'; end if;
  update veto.remediation_playbook_promotion_requests
    set state='CANCELLED',cancelled_by=caller,cancelled_at=now(),cancellation_reason=trim(p_reason)
    where request_id=p_request_id;
  return jsonb_build_object('request_id',p_request_id,'state','CANCELLED','cancelled_by',caller);
end;
$$;

create or replace function public.veto_operator_remediation_promotion_requests()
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
    'request_id',p.request_id,'review_id',p.review_id,'experiment_id',p.experiment_id,
    'problem_class',p.problem_class,'from_playbook_id',p.from_playbook_id,'to_playbook_id',p.to_playbook_id,
    'state',p.state,'requested_by',p.requested_by,'requested_at',p.requested_at,
    'approved_by',p.approved_by,'approved_at',p.approved_at,'executed_by',p.executed_by,'executed_at',p.executed_at,
    'cancelled_by',p.cancelled_by,'cancelled_at',p.cancelled_at,'cancellation_reason',p.cancellation_reason,
    'two_person_rule_satisfied',(p.approved_by is not null and p.approved_by<>p.requested_by),
    'automatic_promotion',false
  ) order by p.requested_at desc),'[]'::jsonb) into payload
  from veto.remediation_playbook_promotion_requests p;
  return payload;
end;
$$;

revoke all on function public.veto_admin_request_remediation_promotion(uuid) from public,anon;
revoke all on function public.veto_admin_approve_remediation_promotion(uuid) from public,anon;
revoke all on function public.veto_admin_execute_remediation_promotion(uuid) from public,anon;
revoke all on function public.veto_admin_cancel_remediation_promotion(uuid,text) from public,anon;
revoke all on function public.veto_operator_remediation_promotion_requests() from public,anon;
grant execute on function public.veto_admin_request_remediation_promotion(uuid) to authenticated;
grant execute on function public.veto_admin_approve_remediation_promotion(uuid) to authenticated;
grant execute on function public.veto_admin_execute_remediation_promotion(uuid) to authenticated;
grant execute on function public.veto_admin_cancel_remediation_promotion(uuid,text) to authenticated;
grant execute on function public.veto_operator_remediation_promotion_requests() to authenticated;

comment on table veto.remediation_playbook_promotion_requests is
  'Two-person ADMIN promotion transaction. Signed review approval never mutates production policy by itself.';
