-- V149: Formal human governance review for remediation experiments.
-- A signed review freezes the evidence available at decision time.
-- APPROVE_PROMOTION is an approval to open a separate promotion action; this migration never mutates the champion registry.

create table if not exists veto.remediation_experiment_reviews (
  review_id uuid primary key default gen_random_uuid(),
  experiment_id uuid not null references veto.remediation_experiments(experiment_id) on delete restrict,
  decision text not null check(decision in ('KEEP_CHAMPION','EXTEND_EXPERIMENT','REJECT_CHALLENGER','APPROVE_PROMOTION')),
  rationale text not null check(length(trim(rationale)) >= 20),
  evidence_snapshot jsonb not null,
  signed_by uuid not null,
  signed_at timestamptz not null default now(),
  methodology_version text not null default 'remediation-experiment-review-v1'
);

create index if not exists remediation_experiment_reviews_lookup_idx
  on veto.remediation_experiment_reviews(experiment_id,signed_at desc);

create unique index if not exists remediation_experiment_one_promotion_approval_idx
  on veto.remediation_experiment_reviews(experiment_id)
  where decision='APPROVE_PROMOTION';

alter table veto.remediation_experiment_reviews enable row level security;
revoke all on veto.remediation_experiment_reviews from anon,authenticated;

create or replace function public.veto_operator_experiment_review_packet(p_experiment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  allowed boolean;
  e veto.remediation_experiments%rowtype;
  guard record;
  comparison record;
  stats record;
  previous_review jsonb;
  integrity_state text;
  review_ready boolean;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select * into e from veto.remediation_experiments where experiment_id=p_experiment_id;
  if not found then raise exception 'experiment not found'; end if;

  select g.* into guard
  from veto.remediation_experiment_guardrails g
  where g.experiment_id=p_experiment_id
  order by g.observed_at desc limit 1;

  select c.* into comparison
  from veto.enterprise_remediation_policy_comparisons c
  where c.problem_class=e.problem_class
    and c.champion_playbook_id=e.champion_playbook_id
    and c.challenger_playbook_id=e.challenger_playbook_id
    and c.methodology_version='remediation-policy-challenger-v1'
  order by c.generated_at desc limit 1;

  select
    count(*)::int as assigned_cases,
    count(*) filter(where a.assigned_arm='CHAMPION')::int as champion_assigned_cases,
    count(*) filter(where a.assigned_arm='CHALLENGER')::int as challenger_assigned_cases,
    count(*) filter(where a.assigned_arm='CHALLENGER' and ack.acknowledgement_id is not null)::int as challenger_acknowledged_cases,
    count(*) filter(where app.application_id is not null)::int as applied_cases,
    count(*) filter(where app.application_source='EXPERIMENT_CHAMPION')::int as champion_applied_cases,
    count(*) filter(where app.application_source='EXPERIMENT_CHALLENGER')::int as challenger_applied_cases,
    count(*) filter(where o.override_id is not null)::int as forced_fallback_cases,
    count(*) filter(where app.application_source='EXPERIMENT_CHAMPION' and eff.evidence_complete)::int as champion_30d_outcomes,
    count(*) filter(where app.application_source='EXPERIMENT_CHALLENGER' and eff.evidence_complete)::int as challenger_30d_outcomes,
    case when count(*)>0 then round((count(*) filter(where app.application_id is not null))::numeric*100/count(*),1) else 0 end as application_coverage_pct,
    case when count(*) filter(where a.assigned_arm='CHALLENGER')>0 then
      round((count(*) filter(where o.override_id is not null))::numeric*100/(count(*) filter(where a.assigned_arm='CHALLENGER')),1)
      else 0 end as forced_fallback_rate_pct,
    case when count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER'))>0 then
      round(
        (count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER') and eff.evidence_complete))::numeric*100 /
        (count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER'))),1
      ) else 0 end as outcome_coverage_pct
  into stats
  from veto.remediation_experiment_assignments a
  left join veto.remediation_experiment_acknowledgements ack on ack.assignment_id=a.assignment_id
  left join veto.remediation_experiment_overrides o on o.assignment_id=a.assignment_id
  left join veto.remediation_case_playbook_applications app on app.assignment_id=a.assignment_id
  left join veto.enterprise_remediation_effectiveness eff
    on eff.case_id=a.case_id and eff.playbook_id=app.playbook_id
   and eff.horizon_hours=720 and eff.methodology_version='remediation-effectiveness-v1'
  where a.experiment_id=p_experiment_id;

  integrity_state:=case
    when stats.assigned_cases < 10 then 'INSUFFICIENT'
    when stats.application_coverage_pct < 80 then 'ATTRITION_RISK'
    when stats.forced_fallback_rate_pct > 10 then 'SAFETY_INTERVENTION_RISK'
    else 'CLEAN'
  end;

  review_ready := (
    e.state in ('PAUSED','COMPLETED')
    and integrity_state='CLEAN'
    and coalesce(guard.state,'')='REVIEW_READY'
    and coalesce(comparison.status,'')='PROMOTION_REVIEW'
    and stats.champion_30d_outcomes >= e.min_cases_before_review
    and stats.challenger_30d_outcomes >= e.min_cases_before_review
  );

  select jsonb_build_object(
    'review_id',r.review_id,'decision',r.decision,'rationale',r.rationale,
    'signed_by',r.signed_by,'signed_at',r.signed_at
  ) into previous_review
  from veto.remediation_experiment_reviews r
  where r.experiment_id=p_experiment_id
  order by r.signed_at desc limit 1;

  return jsonb_build_object(
    'generated_at',now(),
    'experiment',jsonb_build_object(
      'experiment_id',e.experiment_id,'problem_class',e.problem_class,'state',e.state,
      'champion_playbook_id',e.champion_playbook_id,'challenger_playbook_id',e.challenger_playbook_id,
      'rollout_pct',e.rollout_pct,'max_cases',e.max_cases,'min_cases_before_review',e.min_cases_before_review,
      'stop_regression_rate',e.stop_regression_rate,'started_at',e.started_at,'stop_reason',e.stop_reason
    ),
    'cohort',jsonb_build_object(
      'assigned_cases',stats.assigned_cases,
      'champion_assigned_cases',stats.champion_assigned_cases,
      'challenger_assigned_cases',stats.challenger_assigned_cases,
      'challenger_acknowledged_cases',stats.challenger_acknowledged_cases,
      'applied_cases',stats.applied_cases,
      'champion_applied_cases',stats.champion_applied_cases,
      'challenger_applied_cases',stats.challenger_applied_cases,
      'forced_fallback_cases',stats.forced_fallback_cases,
      'champion_30d_outcomes',stats.champion_30d_outcomes,
      'challenger_30d_outcomes',stats.challenger_30d_outcomes,
      'application_coverage_pct',stats.application_coverage_pct,
      'forced_fallback_rate_pct',stats.forced_fallback_rate_pct,
      'outcome_coverage_pct',stats.outcome_coverage_pct,
      'integrity_state',integrity_state
    ),
    'guardrail',case when guard is null then null else to_jsonb(guard) end,
    'comparison',case when comparison is null then null else to_jsonb(comparison) end,
    'promotion_review_allowed',review_ready,
    'previous_review',previous_review,
    'promotion_authority',false
  );
end;
$$;

create or replace function public.veto_operator_sign_experiment_review(
  p_experiment_id uuid,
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
  promotion_allowed boolean;
  experiment_state text;
begin
  select u.role into role_value
  from veto.enterprise_operator_users u
  where u.user_id=caller and u.enabled=true and u.disabled_at is null;
  if caller is null or role_value is null then raise exception 'operator access required'; end if;
  if p_decision not in ('KEEP_CHAMPION','EXTEND_EXPERIMENT','REJECT_CHALLENGER','APPROVE_PROMOTION') then raise exception 'invalid review decision'; end if;
  if length(trim(coalesce(p_rationale,''))) < 20 then raise exception 'review rationale must be at least 20 characters'; end if;

  packet:=public.veto_operator_experiment_review_packet(p_experiment_id);
  promotion_allowed:=coalesce((packet->>'promotion_review_allowed')::boolean,false);
  experiment_state:=packet#>>'{experiment,state}';

  if p_decision='APPROVE_PROMOTION' then
    if role_value <> 'ADMIN' then raise exception 'ADMIN role required for promotion approval'; end if;
    if not promotion_allowed then raise exception 'promotion review gates are not satisfied'; end if;
  end if;

  if p_decision='EXTEND_EXPERIMENT' and experiment_state='STOPPED' then
    raise exception 'stopped experiment cannot be extended by review';
  end if;

  insert into veto.remediation_experiment_reviews(
    experiment_id,decision,rationale,evidence_snapshot,signed_by
  ) values(
    p_experiment_id,p_decision,trim(p_rationale),packet,caller
  ) returning review_id into review_id_value;

  return review_id_value;
end;
$$;

revoke all on function public.veto_operator_experiment_review_packet(uuid) from public,anon;
revoke all on function public.veto_operator_sign_experiment_review(uuid,text,text) from public,anon;
grant execute on function public.veto_operator_experiment_review_packet(uuid) to authenticated;
grant execute on function public.veto_operator_sign_experiment_review(uuid,text,text) to authenticated;

comment on table veto.remediation_experiment_reviews is
  'Append-only signed human decisions with frozen experiment evidence. APPROVE_PROMOTION does not mutate production policy.';
