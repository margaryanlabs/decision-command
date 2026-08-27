-- V131: Operator Account 360.
-- Cross-client drill-down is explicit-operator-only and read-only.

create or replace function public.veto_operator_account_360(p_contract_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  caller uuid := auth.uid();
  allowed boolean;
  base_row record;
  payload jsonb;
  health_history jsonb := '[]'::jsonb;
  renewal_history jsonb := '[]'::jsonb;
  sla_history jsonb := '[]'::jsonb;
  outcome_history jsonb := '[]'::jsonb;
  due_diligence jsonb := null;
  usage_snapshot jsonb := null;
begin
  if caller is null then
    raise exception 'authentication required';
  end if;

  select exists(
    select 1 from veto.enterprise_operator_users u
    where u.user_id=caller and u.enabled=true and u.disabled_at is null
  ) into allowed;
  if not allowed then
    raise exception 'operator access required';
  end if;

  select * into base_row
  from veto.enterprise_operator_command_center
  where contract_id=p_contract_id;
  if not found then
    raise exception 'enterprise contract not found';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'generated_at',h.generated_at,
    'state',h.state,
    'score',h.score,
    'confidence',h.confidence,
    'priority',h.priority,
    'recommended_operator_action',h.recommended_operator_action,
    'reasons',h.reasons,
    'observed_inputs',h.observed_inputs
  ) order by h.generated_at desc), '[]'::jsonb)
  into health_history
  from (
    select * from veto.enterprise_customer_health
    where contract_id=p_contract_id order by generated_at desc limit 50
  ) h;

  select coalesce(jsonb_agg(jsonb_build_object(
    'generated_at',r.generated_at,
    'state',r.state,
    'expansion_candidates',r.expansion_candidates,
    'reasons',r.reasons,
    'observed_inputs',r.observed_inputs
  ) order by r.generated_at desc), '[]'::jsonb)
  into renewal_history
  from (
    select * from veto.renewal_expansion_assessments
    where contract_id=p_contract_id order by generated_at desc limit 50
  ) r;

  select coalesce(jsonb_agg(jsonb_build_object(
    'generated_at',s.generated_at,
    'window_hours',s.window_hours,
    'state',s.state,
    'availability_pct',s.availability_pct,
    'decision_latency_p95_ms',s.decision_latency_p95_ms,
    'data_freshness_p95_seconds',s.data_freshness_p95_seconds,
    'support_response_minutes',s.support_response_minutes,
    'entitlement_breach_count',s.entitlement_breach_count,
    'breached_metrics',s.breached_metrics,
    'warnings',s.warnings,
    'service_credit_eligible',s.service_credit_eligible,
    'renewal_risk',s.renewal_risk
  ) order by s.generated_at desc), '[]'::jsonb)
  into sla_history
  from (
    select * from veto.enterprise_sla_assessments
    where contract_id=p_contract_id order by generated_at desc limit 80
  ) s;

  select coalesce(jsonb_agg(jsonb_build_object(
    'generated_at',o.generated_at,
    'window_days',o.window_days,
    'attribution_status',o.attribution_status,
    'verified_24h_outcomes',o.verified_24h_outcomes,
    'true_veto_count',o.true_veto_count,
    'false_veto_count',o.false_veto_count,
    'true_approval_count',o.true_approval_count,
    'false_approval_count',o.false_approval_count,
    'avoided_loss_bps',o.avoided_loss_bps,
    'missed_opportunity_bps',o.missed_opportunity_bps,
    'mean_realized_net_edge_bps',o.mean_realized_net_edge_bps,
    'positive_net_edge_rate',o.positive_net_edge_rate,
    'mean_execution_cost_bps',o.mean_execution_cost_bps
  ) order by o.generated_at desc), '[]'::jsonb)
  into outcome_history
  from (
    select o.* from veto.pilot_outcome_reports o
    join veto.enterprise_contracts c on c.workspace_id=o.workspace_id
    where c.contract_id=p_contract_id order by o.generated_at desc limit 30
  ) o;

  -- Optional newer layers are loaded dynamically so Account 360 stays compatible
  -- when their migrations are not yet installed in a target environment.
  if to_regclass('veto.due_diligence_packs') is not null then
    execute $q$
      select jsonb_build_object(
        'generated_at',generated_at,
        'readiness',readiness,
        'completeness_pct',completeness_pct,
        'critical_gaps',critical_gaps
      )
      from veto.due_diligence_packs
      order by generated_at desc limit 1
    $q$ into due_diligence;
  end if;

  if to_regclass('veto.enterprise_usage_snapshots') is not null then
    execute $q$
      select to_jsonb(x) - 'contract_id'
      from veto.enterprise_usage_snapshots x
      where contract_id=$1 order by observed_at desc limit 1
    $q$ into usage_snapshot using p_contract_id;
  end if;

  payload := jsonb_build_object(
    'generated_at',now(),
    'account',to_jsonb(base_row),
    'health_history',health_history,
    'renewal_history',renewal_history,
    'sla_history',sla_history,
    'outcome_history',outcome_history,
    'due_diligence',due_diligence,
    'usage_snapshot',usage_snapshot,
    'boundaries',jsonb_build_object(
      'read_only',true,
      'operator_only',true,
      'automatic_commercial_actions',false,
      'live_execution_authority',false
    )
  );
  return payload;
end;
$$;

revoke all on function public.veto_operator_account_360(uuid) from public,anon;
grant execute on function public.veto_operator_account_360(uuid) to authenticated;

comment on function public.veto_operator_account_360(uuid) is
  'Operator-only enterprise account drill-down. Read-only; cannot mutate contracts, entitlements, pricing, client state or execution.';
