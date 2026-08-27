-- V147: Prevent retrospective experiment re-attribution.
-- Once a playbook application is confirmed for an assignment, forced champion fallback is no longer allowed.

create or replace function public.veto_operator_force_champion_fallback(
  p_case_id uuid,
  p_assignment_id uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid:=auth.uid();
  allowed boolean;
  a record;
  latest_guardrail text;
  existing record;
begin
  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  if length(trim(coalesce(p_reason,''))) < 12 then raise exception 'fallback reason must be at least 12 characters'; end if;

  select a.assignment_id,a.case_id,a.assigned_arm,a.assigned_playbook_id,
         e.experiment_id,e.state,e.champion_playbook_id,e.challenger_playbook_id
    into a
  from veto.remediation_experiment_assignments a
  join veto.remediation_experiments e on e.experiment_id=a.experiment_id
  where a.assignment_id=p_assignment_id and a.case_id=p_case_id;
  if not found then raise exception 'experiment assignment not found for case'; end if;
  if a.assigned_arm <> 'CHALLENGER' then raise exception 'forced champion fallback applies only to challenger assignments'; end if;

  if exists(select 1 from veto.remediation_case_playbook_applications app where app.assignment_id=p_assignment_id) then
    raise exception 'fallback is locked after playbook application confirmation';
  end if;

  select state into latest_guardrail
  from veto.remediation_experiment_guardrails g
  where g.experiment_id=a.experiment_id
  order by g.observed_at desc limit 1;

  if a.state not in ('PAUSED','STOPPED') and coalesce(latest_guardrail,'') <> 'PAUSE_REQUIRED' then
    raise exception 'champion fallback requires paused/stopped experiment or PAUSE_REQUIRED guardrail';
  end if;

  select * into existing from veto.remediation_experiment_overrides where assignment_id=p_assignment_id;
  if found then
    return jsonb_build_object(
      'forced_champion',true,'already_overridden',true,'override_id',existing.override_id,
      'assignment_id',p_assignment_id,'case_id',p_case_id,'effective_playbook_id',existing.effective_playbook_id,
      'overridden_by',existing.overridden_by,'overridden_at',existing.overridden_at,
      'global_champion_changed',false,'assignment_mutated',false
    );
  end if;

  insert into veto.remediation_experiment_overrides(
    assignment_id,case_id,original_playbook_id,effective_playbook_id,reason,overridden_by
  ) values(
    p_assignment_id,p_case_id,a.assigned_playbook_id,a.champion_playbook_id,trim(p_reason),caller
  ) returning * into existing;

  insert into veto.enterprise_operator_case_events(case_id,actor_user_id,event_type,from_value,to_value,note)
  values(p_case_id,caller,'EXPERIMENT_FORCED_CHAMPION',a.assigned_playbook_id,a.champion_playbook_id,trim(p_reason));

  return jsonb_build_object(
    'forced_champion',true,'already_overridden',false,'override_id',existing.override_id,
    'assignment_id',p_assignment_id,'case_id',p_case_id,'effective_playbook_id',a.champion_playbook_id,
    'overridden_by',caller,'overridden_at',existing.overridden_at,
    'global_champion_changed',false,'assignment_mutated',false
  );
end;
$$;

comment on function public.veto_operator_force_champion_fallback(uuid,uuid,text) is
  'Per-case safety fallback before application confirmation only. Never rewrites an already-applied challenger outcome.';
