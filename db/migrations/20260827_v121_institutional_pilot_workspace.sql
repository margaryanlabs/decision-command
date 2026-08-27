-- V121: Institutional pilot workspace.
-- Paper/read-only commercial pilot surface. No live execution authority.

create table if not exists veto.pilot_workspaces (
  workspace_id uuid primary key default gen_random_uuid(),
  organization_name text not null,
  model_version text not null,
  status text not null default 'ACTIVE' check(status in ('ACTIVE','PAUSED','ENDED')),
  mode text not null default 'PAPER' check(mode='PAPER'),
  live_execution_allowed boolean not null default false check(live_execution_allowed=false),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists veto.pilot_workspace_members (
  workspace_id uuid not null references veto.pilot_workspaces(workspace_id) on delete cascade,
  user_id uuid not null,
  role text not null default 'VIEWER' check(role in ('VIEWER','ANALYST','ADMIN')),
  created_at timestamptz not null default now(),
  primary key(workspace_id,user_id)
);

create table if not exists veto.pilot_workspace_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references veto.pilot_workspaces(workspace_id) on delete cascade,
  observed_at timestamptz not null default now(),
  runtime_state text not null default 'OFFLINE',
  pilot_state text not null default 'LIMITED' check(pilot_state in ('ACTIVE','LIMITED','PAUSED')),
  latest_decisions jsonb not null default '[]'::jsonb,
  intelligence_summary jsonb not null default '{}'::jsonb,
  allocation_summary jsonb not null default '{}'::jsonb,
  execution_summary jsonb not null default '{}'::jsonb,
  decision_quality jsonb not null default '{}'::jsonb,
  model_passport jsonb not null default '{}'::jsonb,
  due_diligence jsonb not null default '{}'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  methodology_version text not null default 'institutional-pilot-v1'
);

create index if not exists pilot_workspace_snapshots_latest_idx
  on veto.pilot_workspace_snapshots(workspace_id,observed_at desc);

alter table veto.pilot_workspaces enable row level security;
alter table veto.pilot_workspace_members enable row level security;
alter table veto.pilot_workspace_snapshots enable row level security;
revoke all on veto.pilot_workspaces from anon,authenticated;
revoke all on veto.pilot_workspace_members from anon,authenticated;
revoke all on veto.pilot_workspace_snapshots from anon,authenticated;

create or replace function public.veto_current_pilot_workspace()
returns jsonb
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  uid uuid := auth.uid();
  result jsonb;
begin
  if uid is null then return null; end if;
  select jsonb_build_object(
    'workspace_id',w.workspace_id,
    'organization_name',w.organization_name,
    'model_version',w.model_version,
    'status',w.status,
    'mode',w.mode,
    'live_execution_allowed',false,
    'member_role',m.role,
    'starts_at',w.starts_at,
    'ends_at',w.ends_at,
    'snapshot',case when s.snapshot_id is null then null else jsonb_build_object(
      'observed_at',s.observed_at,
      'runtime_state',s.runtime_state,
      'pilot_state',s.pilot_state,
      'latest_decisions',s.latest_decisions,
      'intelligence_summary',s.intelligence_summary,
      'allocation_summary',s.allocation_summary,
      'execution_summary',s.execution_summary,
      'decision_quality',s.decision_quality,
      'model_passport',s.model_passport,
      'due_diligence',s.due_diligence,
      'limitations',s.limitations
    ) end
  ) into result
  from veto.pilot_workspace_members m
  join veto.pilot_workspaces w on w.workspace_id=m.workspace_id
  left join lateral (
    select * from veto.pilot_workspace_snapshots ps
    where ps.workspace_id=w.workspace_id order by observed_at desc limit 1
  ) s on true
  where m.user_id=uid and w.status in ('ACTIVE','PAUSED')
  order by w.created_at desc limit 1;
  return result;
end $$;

revoke all on function public.veto_current_pilot_workspace() from public,anon;
grant execute on function public.veto_current_pilot_workspace() to authenticated;

comment on function public.veto_current_pilot_workspace() is
  'Membership-scoped institutional pilot snapshot. Sanitized read-only surface; never exposes raw evidence or execution authority.';
