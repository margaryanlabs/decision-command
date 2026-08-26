-- V105: owner-scoped Financial Intelligence Officer workspace API.
-- Browser clients may create/read their own mission summaries, but raw evidence,
-- provider rights and worker-owned assessment tables stay private.

create table if not exists public.veto_fio_workspace_latest (
  mission_id uuid primary key references veto.intelligence_missions(mission_id) on delete cascade,
  user_id uuid not null,
  target text not null,
  objective text not null,
  horizon text not null,
  priority text not null,
  mission_status text not null,
  assessment_id uuid,
  generated_at timestamptz,
  overall_coverage numeric,
  confidence numeric,
  warning_state text,
  decision_impact text,
  fail_closed boolean,
  critical_findings jsonb not null default '[]'::jsonb,
  key_unknowns jsonb not null default '[]'::jsonb,
  red_team_case text,
  updated_at timestamptz not null default now()
);

alter table public.veto_fio_workspace_latest enable row level security;
revoke all on public.veto_fio_workspace_latest from anon, authenticated;
grant select on public.veto_fio_workspace_latest to authenticated;

drop policy if exists veto_fio_workspace_owner_read on public.veto_fio_workspace_latest;
create policy veto_fio_workspace_owner_read
  on public.veto_fio_workspace_latest
  for select to authenticated
  using (auth.uid() = user_id);

create or replace function veto.sync_fio_workspace_from_mission()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  if new.user_id is null then
    return new;
  end if;
  insert into public.veto_fio_workspace_latest(
    mission_id,user_id,target,objective,horizon,priority,mission_status,updated_at
  ) values(
    new.mission_id,new.user_id,new.target,new.objective,new.horizon,new.priority,new.status,now()
  )
  on conflict(mission_id) do update set
    user_id=excluded.user_id,
    target=excluded.target,
    objective=excluded.objective,
    horizon=excluded.horizon,
    priority=excluded.priority,
    mission_status=excluded.mission_status,
    updated_at=now();
  return new;
end $$;

create or replace function veto.sync_fio_workspace_from_assessment()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
declare m veto.intelligence_missions%rowtype;
begin
  select * into m from veto.intelligence_missions where mission_id=new.mission_id;
  if m.user_id is null then
    return new;
  end if;
  insert into public.veto_fio_workspace_latest(
    mission_id,user_id,target,objective,horizon,priority,mission_status,
    assessment_id,generated_at,overall_coverage,confidence,warning_state,
    decision_impact,fail_closed,critical_findings,key_unknowns,red_team_case,updated_at
  ) values(
    m.mission_id,m.user_id,m.target,m.objective,m.horizon,m.priority,m.status,
    new.assessment_id,new.generated_at,new.overall_coverage,new.confidence,new.warning_state,
    new.decision_impact,new.fail_closed,new.critical_findings,new.key_unknowns,new.red_team_case,now()
  )
  on conflict(mission_id) do update set
    assessment_id=excluded.assessment_id,
    generated_at=excluded.generated_at,
    overall_coverage=excluded.overall_coverage,
    confidence=excluded.confidence,
    warning_state=excluded.warning_state,
    decision_impact=excluded.decision_impact,
    fail_closed=excluded.fail_closed,
    critical_findings=excluded.critical_findings,
    key_unknowns=excluded.key_unknowns,
    red_team_case=excluded.red_team_case,
    mission_status=excluded.mission_status,
    updated_at=now()
  where public.veto_fio_workspace_latest.generated_at is null
     or excluded.generated_at >= public.veto_fio_workspace_latest.generated_at;
  return new;
end $$;

drop trigger if exists trg_sync_fio_workspace_mission on veto.intelligence_missions;
create trigger trg_sync_fio_workspace_mission
after insert or update of target,objective,horizon,priority,status on veto.intelligence_missions
for each row execute function veto.sync_fio_workspace_from_mission();

drop trigger if exists trg_sync_fio_workspace_assessment on veto.intelligence_assessments;
create trigger trg_sync_fio_workspace_assessment
after insert on veto.intelligence_assessments
for each row execute function veto.sync_fio_workspace_from_assessment();

insert into public.veto_fio_workspace_latest(
  mission_id,user_id,target,objective,horizon,priority,mission_status,
  assessment_id,generated_at,overall_coverage,confidence,warning_state,
  decision_impact,fail_closed,critical_findings,key_unknowns,red_team_case,updated_at
)
select distinct on (m.mission_id)
  m.mission_id,m.user_id,m.target,m.objective,m.horizon,m.priority,m.status,
  a.assessment_id,a.generated_at,a.overall_coverage,a.confidence,a.warning_state,
  a.decision_impact,a.fail_closed,coalesce(a.critical_findings,'[]'::jsonb),
  coalesce(a.key_unknowns,'[]'::jsonb),a.red_team_case,now()
from veto.intelligence_missions m
left join veto.intelligence_assessments a on a.mission_id=m.mission_id
where m.user_id is not null
order by m.mission_id,a.generated_at desc nulls last
on conflict(mission_id) do update set
  assessment_id=excluded.assessment_id,
  generated_at=excluded.generated_at,
  overall_coverage=excluded.overall_coverage,
  confidence=excluded.confidence,
  warning_state=excluded.warning_state,
  decision_impact=excluded.decision_impact,
  fail_closed=excluded.fail_closed,
  critical_findings=excluded.critical_findings,
  key_unknowns=excluded.key_unknowns,
  red_team_case=excluded.red_team_case,
  updated_at=now();

create or replace function public.veto_create_intelligence_mission(
  p_target text,
  p_objective text,
  p_horizon text default '24h',
  p_priority text default 'CAPITAL_PRESERVATION',
  p_user_thesis text default null
)
returns uuid
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_target text := upper(trim(p_target));
  v_objective text := trim(p_objective);
begin
  if v_user is null then
    raise exception 'AUTHENTICATION_REQUIRED';
  end if;
  if v_target = '' or length(v_target) > 32 then
    raise exception 'INVALID_TARGET';
  end if;
  if v_objective = '' or length(v_objective) > 1000 then
    raise exception 'INVALID_OBJECTIVE';
  end if;
  if p_horizon not in ('1h','4h','24h','7d','30d') then
    raise exception 'INVALID_HORIZON';
  end if;
  if p_priority not in ('CAPITAL_PRESERVATION','ASYMMETRIC_OPPORTUNITY','REGIME_CHANGE','THESIS_BREAK','UNKNOWN_UNKNOWN') then
    raise exception 'INVALID_PRIORITY';
  end if;

  insert into veto.intelligence_missions(
    user_id,target,objective,horizon,priority,user_thesis,status
  ) values(
    v_user,v_target,v_objective,p_horizon,p_priority,nullif(trim(p_user_thesis),''),'ACTIVE'
  ) returning mission_id into v_id;
  return v_id;
end $$;

revoke all on function public.veto_create_intelligence_mission(text,text,text,text,text) from public, anon;
grant execute on function public.veto_create_intelligence_mission(text,text,text,text,text) to authenticated;

comment on function public.veto_create_intelligence_mission(text,text,text,text,text) is
  'Authenticated FIO mission creation. Planning/evidence/assessment remain worker-owned.';
