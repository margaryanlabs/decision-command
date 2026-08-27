-- V130: Operator-only Today workspace boundary.
-- Cross-client enterprise visibility is deny-by-default and requires explicit operator membership.

create table if not exists veto.enterprise_operator_users (
  user_id uuid primary key,
  role text not null default 'OPERATOR' check(role in ('OPERATOR','ADMIN')),
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  disabled_at timestamptz
);

alter table veto.enterprise_operator_users enable row level security;
revoke all on veto.enterprise_operator_users from anon, authenticated;

create or replace function public.veto_operator_today_queue()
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
  if caller is null then raise exception 'authentication required'; end if;
  select exists(select 1 from veto.enterprise_operator_users u where u.user_id=caller and u.enabled=true and u.disabled_at is null) into allowed;
  if not allowed then raise exception 'operator access required'; end if;

  select jsonb_build_object(
    'generated_at', now(),
    'summary', jsonb_build_object(
      'critical_today', count(*) filter(where operator_queue='CRITICAL_TODAY'),
      'sla_breach', count(*) filter(where operator_queue='SLA_BREACH'),
      'at_risk', count(*) filter(where operator_queue='AT_RISK'),
      'renewal_due', count(*) filter(where operator_queue='RENEWAL_DUE'),
      'expansion_ready', count(*) filter(where operator_queue='EXPANSION_READY'),
      'renewal_ready', count(*) filter(where operator_queue='RENEWAL_READY'),
      'monitor', count(*) filter(where operator_queue='MONITOR')
    ),
    'accounts', coalesce(jsonb_agg(jsonb_build_object(
      'contract_id', contract_id,
      'organization_name', organization_name,
      'contract_status', contract_status,
      'annual_price_usd', annual_price_usd,
      'starts_at', starts_at,
      'renewal_due_at', renewal_due_at,
      'health_state', health_state,
      'health_priority', health_priority,
      'health_confidence', health_confidence,
      'health_reasons', health_reasons,
      'recommended_operator_action', recommended_operator_action,
      'renewal_state', renewal_state,
      'expansion_candidates', expansion_candidates,
      'renewal_reasons', renewal_reasons,
      'sla_state', sla_state,
      'renewal_risk', renewal_risk,
      'breached_metrics', breached_metrics,
      'outcome_window_days', outcome_window_days,
      'verified_24h_outcomes', verified_24h_outcomes,
      'true_veto_count', true_veto_count,
      'false_veto_count', false_veto_count,
      'mean_realized_net_edge_bps', mean_realized_net_edge_bps,
      'positive_net_edge_rate', positive_net_edge_rate,
      'operator_queue', operator_queue,
      'operator_priority', operator_priority
    ) order by operator_priority desc, organization_name), '[]'::jsonb)
  ) into payload
  from veto.enterprise_operator_command_center;
  return payload;
end;
$$;

revoke all on function public.veto_operator_today_queue() from public, anon;
grant execute on function public.veto_operator_today_queue() to authenticated;

comment on function public.veto_operator_today_queue() is
  'Explicit operator-only cross-client queue. Deny-by-default; has no authority to mutate contracts, entitlements, pricing, execution, or client state.';
