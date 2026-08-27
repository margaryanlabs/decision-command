-- V137: Operator-only remediation effectiveness read surface.

create or replace function public.veto_operator_remediation_effectiveness(p_contract_id uuid)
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
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  if not exists(select 1 from veto.enterprise_contracts where contract_id=p_contract_id) then raise exception 'contract not found'; end if;

  select jsonb_build_object(
    'case_results', coalesce((
      select jsonb_agg(jsonb_build_object(
        'case_id',e.case_id,'playbook_id',e.playbook_id,'horizon_hours',e.horizon_hours,
        'status',e.status,'effectiveness_score',e.effectiveness_score,'recovery_hours',e.recovery_hours,
        'improved_dimensions',e.improved_dimensions,'regressed_dimensions',e.regressed_dimensions,
        'evidence_complete',e.evidence_complete,'evaluated_at',e.evaluated_at
      ) order by e.evaluated_at desc)
      from veto.enterprise_remediation_effectiveness e where e.contract_id=p_contract_id
    ),'[]'::jsonb),
    'playbook_performance', coalesce((
      select jsonb_agg(jsonb_build_object(
        'playbook_id',p.playbook_id,'evaluated_cases',p.evaluated_cases,'effective_cases',p.effective_cases,
        'partial_cases',p.partial_cases,'regressed_cases',p.regressed_cases,'effectiveness_rate',p.effectiveness_rate,
        'regression_rate',p.regression_rate,'median_recovery_hours',p.median_recovery_hours,'sample_status',p.sample_status,
        'updated_at',p.updated_at
      ) order by p.playbook_id)
      from veto.enterprise_remediation_playbook_performance p
      where p.playbook_id in (select distinct e.playbook_id from veto.enterprise_remediation_effectiveness e where e.contract_id=p_contract_id and e.playbook_id is not null)
    ),'[]'::jsonb),
    'boundaries',jsonb_build_object('research_only',true,'auto_playbook_promotion',false,'auto_case_mutation',false)
  ) into payload;
  return payload;
end;
$$;

revoke all on function public.veto_operator_remediation_effectiveness(uuid) from public,anon;
grant execute on function public.veto_operator_remediation_effectiveness(uuid) to authenticated;
