-- V143: Operator-only case experiment exposure.
-- Makes controlled remediation experiments visible to the human operator handling a case.
-- Read-only: no assignment, experiment state, case plan, or champion role can be mutated here.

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
    'latest_guardrail',(
      select jsonb_build_object(
        'state',g.state,
        'reason',g.reason,
        'champion_cases',g.champion_cases,
        'challenger_cases',g.challenger_cases,
        'challenger_regression_rate',g.challenger_regression_rate,
        'challenger_effectiveness_rate',g.challenger_effectiveness_rate,
        'observed_at',g.observed_at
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
  where c.contract_id=p_contract_id;

  return payload;
end;
$$;

revoke all on function public.veto_operator_case_experiment_exposure(uuid) from public,anon;
grant execute on function public.veto_operator_case_experiment_exposure(uuid) to authenticated;

comment on function public.veto_operator_case_experiment_exposure(uuid) is
  'Operator-only read model exposing champion/challenger assignment and guardrail context inside case workflow.';
