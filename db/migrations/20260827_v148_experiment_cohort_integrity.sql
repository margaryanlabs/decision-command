-- V148: Experiment cohort integrity read model.
-- Separates assignment, acknowledgement, application, safety fallback and 30-day outcome coverage.
-- REVIEW_READY never implies promotion; integrity gates only determine whether a human review is methodologically credible.

create or replace function public.veto_operator_remediation_experiments()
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
    'experiment_id',e.experiment_id,
    'problem_class',e.problem_class,
    'champion_playbook_id',e.champion_playbook_id,
    'challenger_playbook_id',e.challenger_playbook_id,
    'state',e.state,
    'rollout_pct',e.rollout_pct,
    'max_cases',e.max_cases,
    'min_cases_before_review',e.min_cases_before_review,
    'stop_regression_rate',e.stop_regression_rate,
    'eligibility',e.eligibility,
    'created_at',e.created_at,
    'started_at',e.started_at,
    'stop_reason',e.stop_reason,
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
    'cohort_integrity_state',case
      when stats.assigned_cases < 10 then 'INSUFFICIENT'
      when stats.application_coverage_pct < 80 then 'ATTRITION_RISK'
      when stats.forced_fallback_rate_pct > 10 then 'SAFETY_INTERVENTION_RISK'
      else 'CLEAN'
    end,
    'latest_guardrail',guard.latest_guardrail,
    'promotion_review_allowed',case
      when coalesce(guard.guardrail_state,'')='REVIEW_READY'
       and stats.application_coverage_pct >= 80
       and stats.forced_fallback_rate_pct <= 10
      then true else false end,
    'promotion_authority',false
  ) order by e.created_at desc),'[]'::jsonb) into payload
  from veto.remediation_experiments e
  cross join lateral (
    select
      count(*)::int as assigned_cases,
      count(*) filter(where a.assigned_arm='CHAMPION')::int as champion_assigned_cases,
      count(*) filter(where a.assigned_arm='CHALLENGER')::int as challenger_assigned_cases,
      count(*) filter(where a.assigned_arm='CHALLENGER' and ack.acknowledgement_id is not null)::int as challenger_acknowledged_cases,
      count(*) filter(where app.application_id is not null)::int as applied_cases,
      count(*) filter(where app.application_source='EXPERIMENT_CHAMPION')::int as champion_applied_cases,
      count(*) filter(where app.application_source='EXPERIMENT_CHALLENGER')::int as challenger_applied_cases,
      count(*) filter(where o.override_id is not null)::int as forced_fallback_cases,
      count(*) filter(where app.application_source='EXPERIMENT_CHAMPION' and eff.horizon_hours=720 and eff.evidence_complete)::int as champion_30d_outcomes,
      count(*) filter(where app.application_source='EXPERIMENT_CHALLENGER' and eff.horizon_hours=720 and eff.evidence_complete)::int as challenger_30d_outcomes,
      case when count(*)>0 then round((count(*) filter(where app.application_id is not null))::numeric*100/count(*),1) else 0 end as application_coverage_pct,
      case when count(*) filter(where a.assigned_arm='CHALLENGER')>0 then round((count(*) filter(where o.override_id is not null))::numeric*100/(count(*) filter(where a.assigned_arm='CHALLENGER')),1) else 0 end as forced_fallback_rate_pct,
      case when count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER'))>0 then
        round(
          (count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER') and eff.horizon_hours=720 and eff.evidence_complete))::numeric*100 /
          (count(*) filter(where app.application_source in ('EXPERIMENT_CHAMPION','EXPERIMENT_CHALLENGER'))),
          1
        )
        else 0 end as outcome_coverage_pct
    from veto.remediation_experiment_assignments a
    left join veto.remediation_experiment_acknowledgements ack on ack.assignment_id=a.assignment_id
    left join veto.remediation_experiment_overrides o on o.assignment_id=a.assignment_id
    left join veto.remediation_case_playbook_applications app on app.assignment_id=a.assignment_id
    left join veto.enterprise_remediation_effectiveness eff on eff.case_id=a.case_id and eff.playbook_id=app.playbook_id and eff.horizon_hours=720 and eff.methodology_version='remediation-effectiveness-v1'
    where a.experiment_id=e.experiment_id
  ) stats
  left join lateral (
    select g.state as guardrail_state,to_jsonb(g) as latest_guardrail
    from veto.remediation_experiment_guardrails g
    where g.experiment_id=e.experiment_id
    order by g.observed_at desc limit 1
  ) guard on true;

  return payload;
end;
$$;

comment on function public.veto_operator_remediation_experiments() is
  'Operator-only experiment read model with cohort integrity, application coverage, safety fallback and verified outcome coverage. No promotion authority.';
