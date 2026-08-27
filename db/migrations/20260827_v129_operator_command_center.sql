-- V129: Enterprise Operator Command Center.
-- Live read model over customer health / renewal / SLA. No automatic commercial actions.

create or replace view veto.enterprise_operator_command_center as
with latest_health as (
  select distinct on (contract_id) *
  from veto.enterprise_customer_health
  order by contract_id, generated_at desc
),
latest_renewal as (
  select distinct on (contract_id) *
  from veto.renewal_expansion_assessments
  order by contract_id, generated_at desc
),
latest_sla as (
  select distinct on (contract_id) *
  from veto.enterprise_sla_assessments
  where window_hours=720
  order by contract_id, generated_at desc
)
select
  c.contract_id,
  c.workspace_id,
  c.organization_name,
  c.status as contract_status,
  c.ends_at as renewal_due_at,
  h.state as health_state,
  h.priority_score as health_priority,
  h.confidence as health_confidence,
  h.reasons as health_reasons,
  h.recommended_operator_action,
  r.state as renewal_state,
  r.expansion_candidates,
  r.reasons as renewal_reasons,
  s.state as sla_state,
  s.renewal_risk,
  s.breached_metrics,
  case
    when h.state='CRITICAL' or r.state='CHURN_RISK' then 'CRITICAL_TODAY'
    when s.state='BREACH' then 'SLA_BREACH'
    when h.state='AT_RISK' then 'AT_RISK'
    when c.ends_at is not null and c.ends_at <= now() then 'RENEWAL_DUE'
    when r.state='EXPAND' then 'EXPANSION_READY'
    when r.state='RENEW' then 'RENEWAL_READY'
    else 'MONITOR'
  end as operator_queue,
  greatest(
    coalesce(h.priority_score,0),
    case
      when h.state='CRITICAL' or r.state='CHURN_RISK' then 95
      when s.state='BREACH' then 90
      when h.state='AT_RISK' then 80
      when c.ends_at is not null and c.ends_at <= now() then 70
      when r.state='EXPAND' then 60
      when r.state='RENEW' then 50
      else 0
    end
  )::integer as operator_priority
from veto.enterprise_contracts c
left join latest_health h on h.contract_id=c.contract_id
left join latest_renewal r on r.contract_id=c.contract_id
left join latest_sla s on s.contract_id=c.contract_id
where c.status in ('ACTIVE','SUSPENDED','PENDING_SIGNATURE');

comment on view veto.enterprise_operator_command_center is
  'Read-only enterprise account queue. It prioritizes operator review and has no authority to renew, reprice, suspend or expand contracts.';

-- Keep this operator/service-side. Do not grant authenticated browser roles global cross-client visibility.
revoke all on veto.enterprise_operator_command_center from anon, authenticated;
