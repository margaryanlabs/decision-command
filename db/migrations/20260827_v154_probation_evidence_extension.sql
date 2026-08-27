-- V154: Controlled post-promotion probation extension for immature evidence.
-- Extensions are explicit ADMIN actions, max two, 15/30 days each.
-- Only PENDING_EVIDENCE can be extended; adverse WATCH/ROLLBACK evidence cannot be deferred.

alter table veto.remediation_promotion_probations
  add column if not exists current_review_due_at timestamptz,
  add column if not exists extension_count integer not null default 0,
  add column if not exists max_extensions integer not null default 2,
  add column if not exists last_extension_at timestamptz;

update veto.remediation_promotion_probations
set current_review_due_at = started_at + interval '30 days'
where current_review_due_at is null;

alter table veto.remediation_promotion_probations
  alter column current_review_due_at set not null;

alter table veto.remediation_promotion_probations
  drop constraint if exists remediation_promotion_probations_extension_count_check;
alter table veto.remediation_promotion_probations
  add constraint remediation_promotion_probations_extension_count_check
  check(extension_count between 0 and 2);

alter table veto.remediation_promotion_probations
  drop constraint if exists remediation_promotion_probations_max_extensions_check;
alter table veto.remediation_promotion_probations
  add constraint remediation_promotion_probations_max_extensions_check
  check(max_extensions between 0 and 2);

create table if not exists veto.remediation_probation_extensions (
  extension_id uuid primary key default gen_random_uuid(),
  probation_id uuid not null references veto.remediation_promotion_probations(probation_id) on delete cascade,
  extension_number integer not null check(extension_number between 1 and 2),
  extension_days integer not null check(extension_days in (15,30)),
  previous_due_at timestamptz not null,
  new_due_at timestamptz not null,
  reason text not null check(length(trim(reason)) >= 20),
  requested_by uuid not null,
  requested_at timestamptz not null default now(),
  methodology_version text not null default 'probation-evidence-extension-v1',
  unique(probation_id,extension_number),
  check(new_due_at > previous_due_at)
);

create table if not exists veto.remediation_probation_extension_observations (
  observation_id uuid primary key default gen_random_uuid(),
  extension_id uuid not null unique references veto.remediation_probation_extensions(extension_id) on delete cascade,
  probation_id uuid not null references veto.remediation_promotion_probations(probation_id) on delete cascade,
  observed_at timestamptz not null default now(),
  review_due_at timestamptz not null,
  evaluated_cases integer not null default 0,
  effectiveness_rate numeric,
  regression_rate numeric,
  median_recovery_hours numeric,
  baseline_evaluated_cases integer not null default 0,
  baseline_effectiveness_rate numeric,
  baseline_regression_rate numeric,
  baseline_median_recovery_hours numeric,
  effectiveness_delta numeric,
  regression_delta numeric,
  recovery_hours_delta numeric,
  state text not null check(state in ('PENDING_EVIDENCE','ON_TRACK','WATCH','ROLLBACK_REVIEW')),
  reasons jsonb not null default '[]'::jsonb,
  evidence_complete boolean not null default false,
  methodology_version text not null default 'probation-evidence-extension-v1'
);

create index if not exists remediation_probation_extensions_lookup_idx
  on veto.remediation_probation_extensions(probation_id,extension_number desc);
create index if not exists remediation_probation_extension_observations_lookup_idx
  on veto.remediation_probation_extension_observations(probation_id,observed_at desc);

alter table veto.remediation_probation_extensions enable row level security;
alter table veto.remediation_probation_extension_observations enable row level security;
revoke all on veto.remediation_probation_extensions from anon,authenticated;
revoke all on veto.remediation_probation_extension_observations from anon,authenticated;

create or replace function public.veto_admin_extend_post_promotion_probation(
  p_probation_id uuid,
  p_extension_days integer,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  role_value text;
  p veto.remediation_promotion_probations%rowtype;
  evidence_state text;
  next_number integer;
  old_due timestamptz;
  next_due timestamptz;
  extension_id_value uuid;
begin
  select u.role into role_value
  from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value <> 'ADMIN' then raise exception 'ADMIN role required'; end if;
  if p_extension_days not in (15,30) then raise exception 'extension must be 15 or 30 days'; end if;
  if length(trim(coalesce(p_reason,''))) < 20 then raise exception 'extension reason must be at least 20 characters'; end if;

  select * into p
  from veto.remediation_promotion_probations
  where probation_id=p_probation_id
  for update;
  if not found then raise exception 'probation not found'; end if;
  if p.status <> 'WATCH' then raise exception 'only WATCH probation can be extended'; end if;
  if p.extension_count >= p.max_extensions then raise exception 'probation extension limit reached'; end if;
  if now() < p.current_review_due_at then raise exception 'current review point has not matured yet'; end if;

  -- Extension is permitted only for immature evidence, never for adverse quality evidence.
  select x.state into evidence_state
  from (
    select o.state,o.observed_at
    from veto.remediation_probation_extension_observations o
    where o.probation_id=p_probation_id
    union all
    select o.state,o.observed_at
    from veto.remediation_promotion_probation_observations o
    where o.probation_id=p_probation_id and o.horizon_days=30
  ) x
  order by x.observed_at desc
  limit 1;

  if coalesce(evidence_state,'') <> 'PENDING_EVIDENCE' then
    raise exception 'probation extension is allowed only for PENDING_EVIDENCE';
  end if;

  if exists(
    select 1 from veto.remediation_playbook_rollback_requests r
    where r.probation_id=p_probation_id and r.state in ('PENDING_SECOND_APPROVAL','APPROVED')
  ) then raise exception 'open rollback transaction blocks extension'; end if;

  next_number:=p.extension_count+1;
  old_due:=p.current_review_due_at;
  next_due:=old_due + make_interval(days=>p_extension_days);

  insert into veto.remediation_probation_extensions(
    probation_id,extension_number,extension_days,previous_due_at,new_due_at,reason,requested_by
  ) values(
    p_probation_id,next_number,p_extension_days,old_due,next_due,trim(p_reason),caller
  ) returning extension_id into extension_id_value;

  update veto.remediation_promotion_probations
  set extension_count=next_number,current_review_due_at=next_due,last_extension_at=now()
  where probation_id=p_probation_id;

  return jsonb_build_object(
    'extension_id',extension_id_value,
    'probation_id',p_probation_id,
    'extension_number',next_number,
    'extension_days',p_extension_days,
    'previous_due_at',old_due,
    'new_due_at',next_due,
    'extensions_remaining',p.max_extensions-next_number,
    'automatic_completion',false,
    'automatic_rollback',false
  );
end;
$$;

-- Refresh operator list with extension maturity/readiness.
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
    'current_review_due_at',p.current_review_due_at,
    'extension_count',p.extension_count,
    'max_extensions',p.max_extensions,
    'last_extension_at',p.last_extension_at,
    'baseline_24h',p.baseline_24h,
    'baseline_168h',p.baseline_168h,
    'observations',coalesce(obs.rows,'[]'::jsonb),
    'extensions',coalesce(ext.rows,'[]'::jsonb),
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
    select jsonb_agg(
      jsonb_build_object(
        'extension_id',e.extension_id,
        'extension_number',e.extension_number,
        'extension_days',e.extension_days,
        'previous_due_at',e.previous_due_at,
        'new_due_at',e.new_due_at,
        'reason',e.reason,
        'requested_by',e.requested_by,
        'requested_at',e.requested_at,
        'observation',case when eo.observation_id is null then null else to_jsonb(eo) end
      ) order by e.extension_number
    ) as rows
    from veto.remediation_probation_extensions e
    left join veto.remediation_probation_extension_observations eo on eo.extension_id=e.extension_id
    where e.probation_id=p.probation_id
  ) ext on true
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

-- Refresh review packet so extensions are frozen into any later human decision.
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
  extensions jsonb;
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

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'extension_id',e.extension_id,'extension_number',e.extension_number,'extension_days',e.extension_days,
      'previous_due_at',e.previous_due_at,'new_due_at',e.new_due_at,'reason',e.reason,
      'requested_by',e.requested_by,'requested_at',e.requested_at,
      'observation',case when eo.observation_id is null then null else to_jsonb(eo) end
    ) order by e.extension_number
  ),'[]'::jsonb) into extensions
  from veto.remediation_probation_extensions e
  left join veto.remediation_probation_extension_observations eo on eo.extension_id=e.extension_id
  where e.probation_id=p_probation_id;

  select x.payload into latest_observation
  from (
    select to_jsonb(eo) as payload,eo.observed_at
    from veto.remediation_probation_extension_observations eo
    where eo.probation_id=p_probation_id
    union all
    select to_jsonb(o),o.observed_at
    from veto.remediation_promotion_probation_observations o
    where o.probation_id=p_probation_id
  ) x
  order by x.observed_at desc limit 1;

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
      'rollback_review_opened_at',p.rollback_review_opened_at,
      'current_review_due_at',p.current_review_due_at,
      'extension_count',p.extension_count,'max_extensions',p.max_extensions,
      'last_extension_at',p.last_extension_at
    ),
    'observations',observations,
    'extensions',extensions,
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

revoke all on function public.veto_admin_extend_post_promotion_probation(uuid,integer,text) from public,anon;
grant execute on function public.veto_admin_extend_post_promotion_probation(uuid,integer,text) to authenticated;

comment on table veto.remediation_probation_extensions is
  'Explicit ADMIN evidence-maturity extensions. Maximum two; only PENDING_EVIDENCE can be extended.';
comment on table veto.remediation_probation_extension_observations is
  'Observed evidence at controlled extension review points; extension never suppresses adverse evidence.';
