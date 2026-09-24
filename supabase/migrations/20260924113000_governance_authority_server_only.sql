-- Server-only governance authority: authenticated Edge Function -> service-only RPC -> existing audited governance primitives.
create table if not exists veto.governance_authority_actions (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null,
  action text not null check (action in ('CHAMPION_REQUEST', 'CHAMPION_APPROVE', 'CHAMPION_SWITCH')),
  reason text not null check (char_length(btrim(reason)) >= 8),
  state text not null check (state in ('PENDING_SECOND_APPROVAL', 'APPROVED', 'EXECUTED')),
  requested_by uuid not null references auth.users(id),
  approved_by uuid references auth.users(id),
  executed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  executed_at timestamptz
);
create unique index if not exists governance_authority_open_champion_case
  on veto.governance_authority_actions(target_id)
  where action='CHAMPION_REQUEST' and state in ('PENDING_SECOND_APPROVAL','APPROVED');

create table if not exists veto.governance_authority_idempotency (
  actor_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  idempotency_key text not null check (char_length(idempotency_key) between 16 and 160),
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key(actor_id, action, idempotency_key)
);

create table if not exists veto.governance_authority_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id),
  action text not null,
  target_id uuid not null,
  reason text not null,
  result jsonb not null,
  occurred_at timestamptz not null default now()
);

alter table veto.governance_authority_actions enable row level security;
alter table veto.governance_authority_idempotency enable row level security;
alter table veto.governance_authority_audit enable row level security;
revoke all on table veto.governance_authority_actions, veto.governance_authority_idempotency, veto.governance_authority_audit from public, anon, authenticated;

create or replace function veto.require_governance_service()
returns void language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true),'') <> 'service_role' then
    raise exception 'governance service authorization required' using errcode='42501';
  end if;
end;
$$;

create or replace function veto.server_governance_action(
  p_actor uuid,
  p_action text,
  p_target uuid,
  p_reason text,
  p_idempotency_key text
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_role text;
  v_existing jsonb;
  v_response jsonb;
  v_request veto.governance_authority_actions%rowtype;
begin
  perform veto.require_governance_service();
  if p_actor is null or p_target is null or nullif(btrim(p_reason),'') is null
    or char_length(btrim(p_reason)) < 8 or nullif(btrim(p_idempotency_key),'') is null then
    raise exception 'invalid governance authority request' using errcode='22023';
  end if;

  select role into v_role from veto.enterprise_operator_users
  where user_id=p_actor and enabled=true and disabled_at is null;
  if v_role is null then raise exception 'operator authority required' using errcode='42501'; end if;
  if p_action in ('PROMOTION_APPROVE','PROMOTION_EXECUTE','CHAMPION_REQUEST','CHAMPION_APPROVE','CHAMPION_SWITCH') and v_role <> 'ADMIN' then
    raise exception 'admin authority required' using errcode='42501';
  end if;

  select response into v_existing from veto.governance_authority_idempotency
  where actor_id=p_actor and action=p_action and idempotency_key=p_idempotency_key;
  if found then return v_existing; end if;

  -- Existing primitives intentionally derive identity from auth.uid(); emulate only inside this service-only wrapper.
  perform set_config('request.jwt.claim.sub',p_actor::text,true);
  perform set_config('request.jwt.claim.role','authenticated',true);

  if p_action='REVIEW_ACCEPT' then
    v_response:=public.veto_operator_review_remediation(p_target,'ACCEPT',btrim(p_reason));
  elsif p_action='REVIEW_REJECT' then
    v_response:=public.veto_operator_review_remediation(p_target,'REJECT',btrim(p_reason));
  elsif p_action='PROMOTION_APPROVE' then
    v_response:=public.veto_admin_approve_remediation_promotion(p_target);
  elsif p_action='PROMOTION_EXECUTE' then
    v_response:=public.veto_admin_execute_remediation_promotion(p_target);
  elsif p_action='CHAMPION_REQUEST' then
    insert into veto.governance_authority_actions(target_id,action,reason,state,requested_by)
    values(p_target,'CHAMPION_REQUEST',btrim(p_reason),'PENDING_SECOND_APPROVAL',p_actor)
    returning * into v_request;
    v_response:=jsonb_build_object('authority_action_id',v_request.id,'state',v_request.state,'automatic_promotion',false);
  elsif p_action='CHAMPION_APPROVE' then
    select * into v_request from veto.governance_authority_actions
    where target_id=p_target and action='CHAMPION_REQUEST' and state='PENDING_SECOND_APPROVAL' for update;
    if not found then raise exception 'champion switch is not awaiting second approval'; end if;
    if v_request.requested_by=p_actor then raise exception 'second approval must be from another admin'; end if;
    update veto.governance_authority_actions set state='APPROVED',approved_by=p_actor,approved_at=now()
    where id=v_request.id;
    v_response:=jsonb_build_object('authority_action_id',v_request.id,'state','APPROVED','automatic_promotion',false);
  elsif p_action='CHAMPION_SWITCH' then
    select * into v_request from veto.governance_authority_actions
    where target_id=p_target and action='CHAMPION_REQUEST' and state='APPROVED' for update;
    if not found then raise exception 'champion switch lacks two-admin approval'; end if;
    if p_actor not in (v_request.requested_by,v_request.approved_by) then
      raise exception 'switch must be executed by one approving admin';
    end if;
    v_response:=jsonb_build_object(
      'case_id',p_target,
      'new_champion',veto.designate_research_champion(p_target,p_actor::text,btrim(p_reason)),
      'automatic_promotion',false
    );
    update veto.governance_authority_actions set state='EXECUTED',executed_by=p_actor,executed_at=now()
    where id=v_request.id;
  else
    raise exception 'unsupported governance action' using errcode='22023';
  end if;

  insert into veto.governance_authority_audit(actor_id,action,target_id,reason,result)
  values(p_actor,p_action,p_target,btrim(p_reason),v_response);
  insert into veto.governance_authority_idempotency(actor_id,action,idempotency_key,response)
  values(p_actor,p_action,p_idempotency_key,v_response);
  return v_response;
end;
$$;

-- Browser roles cannot call mutation primitives directly. The Edge Function re-authenticates and calls the wrapper.
revoke all on function public.veto_operator_review_remediation(uuid,text,text) from public, anon, authenticated;
revoke all on function public.veto_admin_approve_remediation_promotion(uuid) from public, anon, authenticated;
revoke all on function public.veto_admin_execute_remediation_promotion(uuid) from public, anon, authenticated;
revoke all on function veto.require_governance_service() from public, anon, authenticated;
revoke all on function veto.server_governance_action(uuid,text,uuid,text,text) from public, anon, authenticated;
grant execute on function veto.server_governance_action(uuid,text,uuid,text,text) to service_role;