# Security-definer review — 2026-09-24

Scope: every currently Advisor-reported authenticated SECURITY DEFINER RPC plus
`public.veto_multimodel_consensus_latest`. Grants were checked in production.

## Common controls verified

- Every reviewed RPC: `anon EXECUTE = false`; `authenticated EXECUTE = true`;
  `service_role EXECUTE = true`.
- Every reviewed RPC has a fixed `search_path=public, veto`; callers cannot
  influence schema/object resolution.
- No reviewed RPC is callable by `anon`.
- The only projection view is selectable by `anon` and `authenticated` on
  purpose; its source table has RLS enabled, no anon/authenticated SELECT grant,
  and only the `veto_worker` policy.

## SAFE_INTENTIONAL — 31 operator-scoped RPCs

Each calls `auth.uid()` and checks enabled membership in
`veto.enterprise_operator_users`; admin mutations also check `role='ADMIN'`.
The definer boundary is required because the underlying operator tables are
RLS-protected. They are not public data APIs.

- `veto_admin_approve_remediation_rollback`, `veto_admin_cancel_remediation_promotion`, `veto_admin_cancel_remediation_rollback`, `veto_admin_execute_remediation_rollback`, `veto_admin_extend_post_promotion_probation`, `veto_admin_request_remediation_promotion`, `veto_admin_request_remediation_rollback`, `veto_admin_sign_probation_review`

- `veto_operator_account_360`, `veto_operator_acknowledge_case_experiment`, `veto_operator_case_experiment_exposure`, `veto_operator_cases`, `veto_operator_confirm_case_playbook_applied`, `veto_operator_create_case`, `veto_operator_create_remediation_experiment`, `veto_operator_experiment_review_packet`, `veto_operator_experiment_reviews`, `veto_operator_force_champion_fallback`, `veto_operator_post_promotion_probations`, `veto_operator_probation_review_packet`, `veto_operator_probation_reviews`, `veto_operator_remediation_effectiveness`, `veto_operator_remediation_experiments`, `veto_operator_remediation_policy_lab`, `veto_operator_remediation_promotion_requests`, `veto_operator_remediation_recommendations`, `veto_operator_remediation_rollback_requests`, `veto_operator_set_remediation_experiment_state`, `veto_operator_sign_experiment_review`, `veto_operator_today_queue`, `veto_operator_update_case`


## SAFE_INTENTIONAL — 15 user/workspace-scoped RPCs

Each uses `auth.uid()` and applies its own ownership, account/workspace, or
user-specific constraint before reading or mutating RLS-protected data.

- `veto_archive_paper_portfolio`, `veto_get_paper_portfolio`, `veto_upsert_paper_portfolio`

- `veto_create_intelligence_mission`, `veto_fio_collection_tasks`, `veto_fio_investigation_workspace`, `veto_fio_source_independence`

- `veto_current_customer_health`, `veto_current_enterprise_contract`, `veto_current_enterprise_sla`, `veto_current_pilot_commercial_recommendation`, `veto_current_pilot_outcome_reports`, `veto_current_pilot_workspace`, `veto_current_renewal_assessment`, `veto_lock_current_pilot_commercial_terms`


## SAFE_INTENTIONAL — authenticated market/read models

- `veto_factor_intelligence` rejects a null `auth.uid()` and returns only
  factor-performance/drift evidence with both execution-authority flags forced
  to false.
- `veto_bot_autonomy_latest` and `veto_strategy_lab_status` are global
  authenticated read projections. They expose no credential, user, or operator
  fields and explicitly state that they grant neither live authority nor
  automatic trade authority.

## PUBLIC_PROJECTION_REVIEWED

`veto_multimodel_consensus_latest` is intentionally SECURITY DEFINER. It
selects only instrument, timestamp, consensus/disagreement, provider
availability, reason codes, and methodology fields from
`veto.multimodel_disagreement_assessments`. The source table is RLS-protected,
has no anon/authenticated SELECT grant, and is writable only by `veto_worker`.
Changing the view to SECURITY INVOKER would make public market consensus empty;
it would not be a security improvement. The view contains no user, portfolio,
credential, operator, or execution data.

## FIX_REQUIRED / SERVICE_ONLY_REQUIRED already applied

The three privileged governance mutations
`veto_operator_review_remediation`,
`veto_admin_approve_remediation_promotion`, and
`veto_admin_execute_remediation_promotion` were revoked from browser roles.
They are available only through the authenticated Edge Function and service-only
authority wrapper with independent role checks, idempotency, audit, mandatory
reason, and two-person controls.
