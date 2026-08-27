-- V122: Institutional pilot outcome reporting.
-- Client value may only be reported from decisions explicitly attributed to a pilot workspace.

alter table veto.pilot_workspaces
  add column if not exists attribution_scope jsonb not null default '{}'::jsonb;

create table if not exists veto.pilot_decision_attributions (
  workspace_id uuid not null references veto.pilot_workspaces(workspace_id) on delete cascade,
  decision_id uuid not null references veto.decision_records(decision_id) on delete cascade,
  attributed_at timestamptz not null default now(),
  attribution_source text not null check(attribution_source in ('PILOT_REQUEST','PILOT_MEMBER_DECISION','ACCOUNT_SCOPE','OPERATOR_REVIEW')),
  attribution_reference text,
  primary key(workspace_id,decision_id)
);

create index if not exists pilot_decision_attributions_decision_idx
  on veto.pilot_decision_attributions(decision_id);

create table if not exists veto.pilot_outcome_reports (
  report_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references veto.pilot_workspaces(workspace_id) on delete cascade,
  generated_at timestamptz not null default now(),
  window_days integer not null check(window_days in (7,30,90)),
  attribution_status text not null check(attribution_status in ('UNATTRIBUTED','INSUFFICIENT','ATTRIBUTED')),
  attributed_decisions integer not null default 0,
  verified_24h_outcomes integer not null default 0,
  enter_count integer not null default 0,
  wait_count integer not null default 0,
  veto_count integer not null default 0,
  true_veto_count integer not null default 0,
  false_veto_count integer not null default 0,
  true_approval_count integer not null default 0,
  false_approval_count integer not null default 0,
  avoided_loss_bps numeric,
  missed_opportunity_bps numeric,
  mean_signed_outcome_bps numeric,
  mean_realized_net_edge_bps numeric,
  positive_net_edge_rate numeric,
  mean_execution_cost_bps numeric,
  limitations jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'pilot-outcome-report-v1',
  unique(workspace_id,window_days,methodology_version)
);

create index if not exists pilot_outcome_reports_workspace_idx
  on veto.pilot_outcome_reports(workspace_id,window_days,generated_at desc);

alter table veto.pilot_decision_attributions enable row level security;
alter table veto.pilot_outcome_reports enable row level security;
revoke all on veto.pilot_decision_attributions from anon,authenticated;
revoke all on veto.pilot_outcome_reports from anon,authenticated;

create or replace function public.veto_current_pilot_outcome_reports()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'window_days',r.window_days,
    'generated_at',r.generated_at,
    'attribution_status',r.attribution_status,
    'attributed_decisions',r.attributed_decisions,
    'verified_24h_outcomes',r.verified_24h_outcomes,
    'enter_count',r.enter_count,
    'wait_count',r.wait_count,
    'veto_count',r.veto_count,
    'true_veto_count',r.true_veto_count,
    'false_veto_count',r.false_veto_count,
    'true_approval_count',r.true_approval_count,
    'false_approval_count',r.false_approval_count,
    'avoided_loss_bps',r.avoided_loss_bps,
    'missed_opportunity_bps',r.missed_opportunity_bps,
    'mean_signed_outcome_bps',r.mean_signed_outcome_bps,
    'mean_realized_net_edge_bps',r.mean_realized_net_edge_bps,
    'positive_net_edge_rate',r.positive_net_edge_rate,
    'mean_execution_cost_bps',r.mean_execution_cost_bps,
    'limitations',r.limitations
  ) order by r.window_days), '[]'::jsonb)
  from veto.pilot_workspace_members m
  join veto.pilot_workspaces w on w.workspace_id=m.workspace_id
  join veto.pilot_outcome_reports r on r.workspace_id=w.workspace_id
  where m.user_id=auth.uid() and w.status in ('ACTIVE','PAUSED');
$$;

revoke all on function public.veto_current_pilot_outcome_reports() from public,anon;
grant execute on function public.veto_current_pilot_outcome_reports() to authenticated;

comment on table veto.pilot_decision_attributions is
  'Explicit auditable mapping required before a decision may contribute to client-specific pilot value reporting.';
comment on table veto.pilot_outcome_reports is
  'Verified pilot outcome summaries. These are decision-quality/value evidence, not guaranteed or realized client P&L.';
