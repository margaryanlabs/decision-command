-- V142: Operator-only governance RPCs for controlled remediation experiments.

create or replace function public.veto_operator_create_remediation_experiment(
  p_problem_class text,
  p_champion_playbook_id text,
  p_challenger_playbook_id text,
  p_rollout_pct numeric default 10,
  p_max_cases integer default 50,
  p_min_cases_before_review integer default 30,
  p_stop_regression_rate numeric default 0.20,
  p_eligibility jsonb default '{}'::jsonb
) returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; new_id uuid;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  if p_rollout_pct <= 0 or p_rollout_pct > 25 then raise exception 'initial rollout must be >0 and <=25 percent'; end if;
  if p_max_cases < 10 or p_max_cases > 500 then raise exception 'max_cases must be between 10 and 500'; end if;
  if p_min_cases_before_review < 10 or p_min_cases_before_review > p_max_cases then raise exception 'invalid min_cases_before_review'; end if;
  if p_stop_regression_rate < 0.05 or p_stop_regression_rate > 0.50 then raise exception 'invalid stop_regression_rate'; end if;
  if p_champion_playbook_id = p_challenger_playbook_id then raise exception 'challenger must differ from champion'; end if;
  insert into veto.remediation_experiments(problem_class,champion_playbook_id,challenger_playbook_id,rollout_pct,max_cases,min_cases_before_review,stop_regression_rate,eligibility,created_by)
  values(trim(p_problem_class),trim(p_champion_playbook_id),trim(p_challenger_playbook_id),p_rollout_pct,p_max_cases,p_min_cases_before_review,p_stop_regression_rate,coalesce(p_eligibility,'{}'::jsonb),caller)
  returning experiment_id into new_id;
  return new_id;
end;
$$;

create or replace function public.veto_operator_set_remediation_experiment_state(
  p_experiment_id uuid,
  p_state text,
  p_reason text default null
) returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare caller uuid:=auth.uid(); allowed boolean; current_state text;
begin
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if caller is null or not allowed then raise exception 'operator access required'; end if;
  select state into current_state from veto.remediation_experiments where experiment_id=p_experiment_id for update;
  if current_state is null then raise exception 'experiment not found'; end if;
  if p_state not in ('RUNNING','PAUSED','STOPPED','COMPLETED') then raise exception 'invalid target state'; end if;
  if p_state='RUNNING' and current_state not in ('DRAFT','PAUSED') then raise exception 'experiment cannot start from current state'; end if;
  if p_state='PAUSED' and current_state <> 'RUNNING' then raise exception 'only running experiments may be paused'; end if;
  if p_state='STOPPED' and current_state not in ('RUNNING','PAUSED','DRAFT') then raise exception 'experiment cannot be stopped from current state'; end if;
  if p_state='COMPLETED' and current_state not in ('RUNNING','PAUSED') then raise exception 'experiment cannot complete from current state'; end if;
  update veto.remediation_experiments set
    state=p_state,
    started_at=case when p_state='RUNNING' and started_at is null then now() else started_at end,
    paused_at=case when p_state='PAUSED' then now() else paused_at end,
    stopped_at=case when p_state='STOPPED' then now() else stopped_at end,
    completed_at=case when p_state='COMPLETED' then now() else completed_at end,
    stop_reason=case when p_state in ('PAUSED','STOPPED') then p_reason else stop_reason end
  where experiment_id=p_experiment_id;
  return jsonb_build_object('experiment_id',p_experiment_id,'state',p_state,'promotion_authority',false);
end;
$$;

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
    'experiment_id',e.experiment_id,'problem_class',e.problem_class,'champion_playbook_id',e.champion_playbook_id,'challenger_playbook_id',e.challenger_playbook_id,
    'state',e.state,'rollout_pct',e.rollout_pct,'max_cases',e.max_cases,'min_cases_before_review',e.min_cases_before_review,'stop_regression_rate',e.stop_regression_rate,
    'eligibility',e.eligibility,'created_at',e.created_at,'started_at',e.started_at,'stop_reason',e.stop_reason,
    'assigned_cases',(select count(*) from veto.remediation_experiment_assignments a where a.experiment_id=e.experiment_id),
    'challenger_cases',(select count(*) from veto.remediation_experiment_assignments a where a.experiment_id=e.experiment_id and a.assigned_arm='CHALLENGER'),
    'latest_guardrail',(select to_jsonb(g) from veto.remediation_experiment_guardrails g where g.experiment_id=e.experiment_id order by g.observed_at desc limit 1),
    'promotion_authority',false
  ) order by e.created_at desc),'[]'::jsonb) into payload from veto.remediation_experiments e;
  return payload;
end;
$$;

revoke all on function public.veto_operator_create_remediation_experiment(text,text,text,numeric,integer,integer,numeric,jsonb) from public,anon;
revoke all on function public.veto_operator_set_remediation_experiment_state(uuid,text,text) from public,anon;
revoke all on function public.veto_operator_remediation_experiments() from public,anon;
grant execute on function public.veto_operator_create_remediation_experiment(text,text,text,numeric,integer,integer,numeric,jsonb) to authenticated;
grant execute on function public.veto_operator_set_remediation_experiment_state(uuid,text,text) to authenticated;
grant execute on function public.veto_operator_remediation_experiments() to authenticated;
