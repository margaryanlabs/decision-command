-- V139: Operator-only read model for remediation policy research.

create or replace function public.veto_operator_remediation_policy_lab()
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid := auth.uid();
  allowed boolean;
  payload jsonb;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;

  select jsonb_build_object(
    'generated_at',now(),
    'policies',coalesce(jsonb_agg(jsonb_build_object(
      'problem_class',r.problem_class,
      'playbook_id',r.playbook_id,
      'role',r.role,
      'enabled',r.enabled,
      'latest_comparison',(
        select jsonb_build_object(
          'champion_playbook_id',c.champion_playbook_id,
          'challenger_playbook_id',c.challenger_playbook_id,
          'champion_cases',c.champion_cases,
          'challenger_cases',c.challenger_cases,
          'status',c.status,
          'effectiveness_delta',c.effectiveness_delta,
          'regression_delta',c.regression_delta,
          'recovery_hours_delta',c.recovery_hours_delta,
          'reasons',c.reasons,
          'generated_at',c.generated_at
        )
        from veto.enterprise_remediation_policy_comparisons c
        where c.problem_class=r.problem_class and c.challenger_playbook_id=r.playbook_id
        order by c.generated_at desc limit 1
      ),
      'performance',(
        select jsonb_build_object(
          'evaluated_cases',p.evaluated_cases,
          'effective_cases',p.effective_cases,
          'partial_cases',p.partial_cases,
          'regressed_cases',p.regressed_cases,
          'effectiveness_rate',p.effectiveness_rate,
          'regression_rate',p.regression_rate,
          'median_recovery_hours',p.median_recovery_hours,
          'sample_status',p.sample_status,
          'updated_at',p.updated_at
        ) from veto.enterprise_remediation_playbook_performance p
        where p.playbook_id=r.playbook_id
      )
    ) order by r.problem_class,r.role,r.playbook_id),'[]'::jsonb)
  ) into payload
  from veto.enterprise_remediation_policy_registry r
  where r.enabled=true;
  return payload;
end;
$$;

revoke all on function public.veto_operator_remediation_policy_lab() from public,anon;
grant execute on function public.veto_operator_remediation_policy_lab() to authenticated;

comment on function public.veto_operator_remediation_policy_lab() is
  'Read-only operator research surface. PROMOTION_REVIEW is evidence for human governance review only and has no policy mutation authority.';
