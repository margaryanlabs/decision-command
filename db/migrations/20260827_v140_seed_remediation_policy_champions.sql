-- V140: Register current deterministic remediation playbooks as champions.
-- This does not create challenger evidence and does not change recommendation behavior.

insert into veto.enterprise_remediation_policy_registry(problem_class,playbook_id,role,enabled)
values
  ('SLA_BREACH','SLA_BREACH_RECOVERY','CHAMPION',true),
  ('CHURN_RISK','CHURN_RISK_RECOVERY','CHAMPION',true),
  ('ENTITLEMENT_PRESSURE','ENTITLEMENT_PRESSURE','CHAMPION',true),
  ('VALUE_EVIDENCE','VALUE_EVIDENCE_DROPOFF','CHAMPION',true)
on conflict(problem_class,playbook_id) do update
set role='CHAMPION',enabled=true,updated_at=now();

comment on table veto.enterprise_remediation_policy_registry is
  'Explicit champion/challenger registry. Champion role changes require a reviewed database/governance change; the challenger runner never promotes automatically.';
