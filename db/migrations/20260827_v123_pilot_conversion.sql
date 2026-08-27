-- V123: Pilot conversion / commercial contract recommendation layer.
-- Pricing is scope-based and evidence-gated. No performance-fee or guaranteed-return claims.

alter table veto.pilot_workspaces
  add column if not exists success_criteria jsonb not null default jsonb_build_object(
    'minimum_verified_outcomes',30,
    'maximum_false_veto_rate',0.35,
    'minimum_positive_net_edge_rate',0.50,
    'minimum_mean_net_edge_bps',0.0,
    'require_attributed_report',true
  ),
  add column if not exists requested_scope jsonb not null default jsonb_build_object(
    'assets',jsonb_build_array('BTC','ETH','SOL'),
    'accounts',1,
    'modules',jsonb_build_array('DECISION','FIO','RISK')
  );

create table if not exists veto.pilot_commercial_recommendations (
  recommendation_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references veto.pilot_workspaces(workspace_id) on delete cascade,
  generated_at timestamptz not null default now(),
  source_window_days integer not null check(source_window_days in (7,30,90)),
  status text not null check(status in ('HOLD','READY_FOR_COMMERCIAL_REVIEW')),
  criteria_passed boolean not null,
  pricing_tier text,
  annual_price_usd integer check(annual_price_usd is null or annual_price_usd > 0),
  success_criteria jsonb not null,
  requested_scope jsonb not null,
  evidence jsonb not null,
  reasons jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'pilot-conversion-v1',
  unique(workspace_id,source_window_days,methodology_version)
);

create index if not exists pilot_commercial_recommendations_workspace_idx
  on veto.pilot_commercial_recommendations(workspace_id,generated_at desc);

alter table veto.pilot_commercial_recommendations enable row level security;
revoke all on veto.pilot_commercial_recommendations from anon,authenticated;

create or replace function public.veto_current_pilot_commercial_recommendation()
returns jsonb
language sql
security definer
set search_path=public,veto
as $$
  select jsonb_build_object(
    'generated_at',r.generated_at,
    'source_window_days',r.source_window_days,
    'status',r.status,
    'criteria_passed',r.criteria_passed,
    'pricing_tier',r.pricing_tier,
    'annual_price_usd',r.annual_price_usd,
    'success_criteria',r.success_criteria,
    'requested_scope',r.requested_scope,
    'evidence',r.evidence,
    'reasons',r.reasons,
    'methodology_version',r.methodology_version
  )
  from veto.pilot_workspace_members m
  join veto.pilot_workspaces w on w.workspace_id=m.workspace_id
  join lateral (
    select * from veto.pilot_commercial_recommendations x
    where x.workspace_id=w.workspace_id
    order by source_window_days desc, generated_at desc limit 1
  ) r on true
  where m.user_id=auth.uid() and w.status in ('ACTIVE','PAUSED')
  order by w.created_at desc limit 1;
$$;

revoke all on function public.veto_current_pilot_commercial_recommendation() from public,anon;
grant execute on function public.veto_current_pilot_commercial_recommendation() to authenticated;

comment on table veto.pilot_commercial_recommendations is
  'Evidence-gated, scope-based commercial recommendation. Never represents guaranteed client P&L or automated contracting authority.';
