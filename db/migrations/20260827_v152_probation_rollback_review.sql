-- V152: Human rollback review for post-promotion probation.
-- Reviews freeze evidence at decision time. APPROVE_ROLLBACK does not mutate the policy registry.

create table if not exists veto.remediation_probation_reviews (
  review_id uuid primary key default gen_random_uuid(),
  probation_id uuid not null references veto.remediation_promotion_probations(probation_id) on delete restrict,
  decision text not null check(decision in ('KEEP_NEW_CHAMPION','APPROVE_ROLLBACK')),
  rationale text not null check(length(trim(rationale)) >= 20),
  evidence_snapshot jsonb not null,
  signed_by uuid not null,
  signed_at timestamptz not null default now(),
  methodology_version text not null default 'post-promotion-rollback-review-v1'
);

create index if not exists remediation_probation_reviews_lookup_idx
  on veto.remediation_probation_reviews(probation_id,signed_at desc);

create unique index if not exists remediation_probation_one_rollback_approval_idx
  on veto.remediation_probation_reviews(probation_id)
  where decision='APPROVE_ROLLBACK';

alter table veto.remediation_probation_reviews enable row level security;
revoke all on veto.remediation_probation_reviews from anon,authenticated;

create or replace function public.veto_operator_post_promotion_probations()
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'probation_id',p.probation_id,
    'request_id',p.request_id,
    'experiment_id',p.experiment_id,
    'problem_class',p.problem_class,
    'previous_champion_id',p.previous_champion_id,
    'new_champion_id',p.new_champion_id,
    'started_at',p.started_at,
    'status',p.status,
    'completed_at',p.completed_at,
    'rollback_review_opened_at',p.rollback_review_opened_at,
    'baseline_24h',p.baseline_24h,
    'baseline_168h',p.baseline_168h,
    'observations',coalesce(obs.rows,'[]'::jsonb),
    'latest_review',review.latest_review,
    'automatic_rollback',false
  ) order by p.started_at desc),'[]'::jsonb) into payload
  from veto.remediation_promotion_probations p
  left join lateral (
    select jsonb_agg(to_jsonb(o) order by o.horizon_days) as rows
    from veto.remediation_promotion_probation_observations o
    where o.probation_id=p.probation_id
  ) obs on true
  left join lateral (
    select jsonb_build_object(
      'review_id',r.review_id,'decision',r.decision,'rationale',r.rationale,
      'signed_by',r.signed_by,'signed_at',r.signed_at
    ) as latest_review
    from veto.remediation_probation_reviews r
    where r.probation_id=p.probation_id
    order by r.signed_at desc limit 1
  ) review on true;

  return payload;
end;
$$;

create or replace function public.veto_operator_probation_review_packet(p_probation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  allowed boolean;
  p veto.remediation_promotion_probations%rowtype;
  latest_observation jsonb;
  observations jsonb;
  current_champion text;
  previous_role text;
  previous_enabled boolean;
  rollback_allowed boolean;
  previous_review jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select * into p from veto.remediation_promotion_probations where probation_id=p_probation_id;
  if not found then raise exception 'probation not found'; end if;

  select coalesce(jsonb_agg(to_jsonb(o) order by o.horizon_days),'[]'::jsonb)
    into observations
  from veto.remediation_promotion_probation_observations o
  where o.probation_id=p_probation_id;

  select to_jsonb(o) into latest_observation
  from veto.remediation_promotion_probation_observations o
  where o.probation_id=p_probation_id
  order by o.observed_at desc limit 1;

  select r.playbook_id into current_champion
  from veto.enterprise_remediation_policy_registry r
  where r.problem_class=p.problem_class and r.role='CHAMPION' and r.enabled=true
  limit 1;

  select r.role,r.enabled into previous_role,previous_enabled
  from veto.enterprise_remediation_policy_registry r
  where r.problem_class=p.problem_class and r.playbook_id=p.previous_champion_id
  limit 1;

  rollback_allowed := (
    p.status='ROLLBACK_REVIEW'
    and coalesce(latest_observation->>'state','')='ROLLBACK_REVIEW'
    and current_champion=p.new_champion_id
    and previous_role='RETIRED'
    and coalesce(previous_enabled,false)=false
  );

  select jsonb_build_object(
    'review_id',r.review_id,'decision',r.decision,'rationale',r.rationale,
    'signed_by',r.signed_by,'signed_at',r.signed_at
  ) into previous_review
  from veto.remediation_probation_reviews r
  where r.probation_id=p_probation_id
  order by r.signed_at desc limit 1;

  return jsonb_build_object(
    'generated_at',now(),
    'probation',jsonb_build_object(
      'probation_id',p.probation_id,'request_id',p.request_id,'experiment_id',p.experiment_id,
      'problem_class',p.problem_class,'previous_champion_id',p.previous_champion_id,
      'new_champion_id',p.new_champion_id,'started_at',p.started_at,'status',p.status,
      'baseline_24h',p.baseline_24h,'baseline_168h',p.baseline_168h,
      'rollback_review_opened_at',p.rollback_review_opened_at
    ),
    'observations',observations,
    'latest_observation',latest_observation,
    'registry',jsonb_build_object(
      'current_champion',current_champion,
      'previous_champion_role',previous_role,
      'previous_champion_enabled',previous_enabled
    ),
    'rollback_review_allowed',rollback_allowed,
    'previous_review',previous_review,
    'automatic_rollback',false
  );
end;
$$;

create or replace function public.veto_admin_sign_probation_review(
  p_probation_id uuid,
  p_decision text,
  p_rationale text
) returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  packet jsonb;
  review_id_value uuid;
  status_value text;
  rollback_allowed boolean;
begin
  select u.role into role_value
  from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;
  if p_decision not in ('KEEP_NEW_CHAMPION','APPROVE_ROLLBACK') then raise exception 'invalid probation review decision'; end if;
  if length(trim(coalesce(p_rationale,''))) < 20 then raise exception 'review rationale must be at least 20 characters'; end if;

  packet:=public.veto_operator_probation_review_packet(p_probation_id);
  status_value:=packet#>>'{probation,status}';
  rollback_allowed:=coalesce((packet->>'rollback_review_allowed')::boolean,false);

  if status_value not in ('WATCH','ROLLBACK_REVIEW') then
    raise exception 'probation does not require a human review';
  end if;
  if p_decision='APPROVE_ROLLBACK' and not rollback_allowed then
    raise exception 'rollback evidence gates are not satisfied';
  end if;

  insert into veto.remediation_probation_reviews(
    probation_id,decision,rationale,evidence_snapshot,signed_by
  ) values(
    p_probation_id,p_decision,trim(p_rationale),packet,caller
  ) returning review_id into review_id_value;

  if p_decision='KEEP_NEW_CHAMPION' then
    update veto.remediation_promotion_probations
      set status='COMPLETED',completed_at=now()
      where probation_id=p_probation_id and status in ('WATCH','ROLLBACK_REVIEW');
  end if;

  return review_id_value;
end;
$$;

create or replace function public.veto_operator_probation_reviews(p_probation_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; payload jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'review_id',r.review_id,'probation_id',r.probation_id,'decision',r.decision,
    'rationale',r.rationale,'evidence_snapshot',r.evidence_snapshot,
    'signed_by',r.signed_by,'signed_at',r.signed_at
  ) order by r.signed_at desc),'[]'::jsonb) into payload
  from veto.remediation_probation_reviews r
  where r.probation_id=p_probation_id;
  return payload;
end;
$$;

revoke all on function public.veto_operator_post_promotion_probations() from public,anon;
revoke all on function public.veto_operator_probation_review_packet(uuid) from public,anon;
revoke all on function public.veto_admin_sign_probation_review(uuid,text,text) from public,anon;
revoke all on function public.veto_operator_probation_reviews(uuid) from public,anon;
grant execute on function public.veto_operator_post_promotion_probations() to authenticated;
grant execute on function public.veto_operator_probation_review_packet(uuid) to authenticated;
grant execute on function public.veto_admin_sign_probation_review(uuid,text,text) to authenticated;
grant execute on function public.veto_operator_probation_reviews(uuid) to authenticated;

comment on table veto.remediation_probation_reviews is
  'Append-only ADMIN decisions over frozen post-promotion evidence. APPROVE_ROLLBACK opens a separate governed rollback transaction.';
