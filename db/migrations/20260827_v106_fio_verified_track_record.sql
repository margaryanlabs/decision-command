-- V106: verified owner-scoped FIO track record.
-- Adds outcome verification summaries without exposing raw evidence/provider rights.

alter table public.veto_fio_workspace_latest
  add column if not exists verified_outcomes integer not null default 0,
  add column if not exists useful_outcomes integer not null default 0,
  add column if not exists false_alarms integer not null default 0,
  add column if not exists unresolved_outcomes integer not null default 0,
  add column if not exists latest_outcome_classification text,
  add column if not exists latest_outcome_horizon text,
  add column if not exists latest_outcome_materiality numeric,
  add column if not exists latest_outcome_at timestamptz;

create index if not exists intelligence_outcomes_assessment_observed_idx
  on veto.intelligence_outcomes(assessment_id, observed_at desc);
create index if not exists intelligence_outcomes_classification_idx
  on veto.intelligence_outcomes(classification, observed_at desc);
create index if not exists intelligence_evidence_mission_known_idx
  on veto.intelligence_evidence(mission_id, known_at desc);

create or replace function veto.refresh_fio_workspace_outcomes(p_mission_id uuid)
returns void
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  v_latest record;
  v_verified integer;
  v_useful integer;
  v_false integer;
  v_unresolved integer;
begin
  select
    count(*)::integer,
    count(*) filter (where o.classification in ('USEFUL_EARLY_SIGNAL','CONFIRMED_LATE','DECISION_CHANGING','PREVENTED_LOSS'))::integer,
    count(*) filter (where o.classification='FALSE_ALARM')::integer,
    count(*) filter (where o.classification='UNRESOLVED')::integer
  into v_verified,v_useful,v_false,v_unresolved
  from veto.intelligence_outcomes o
  join veto.intelligence_assessments a on a.assessment_id=o.assessment_id
  where a.mission_id=p_mission_id;

  select o.classification,o.horizon,o.materiality,o.observed_at
    into v_latest
  from veto.intelligence_outcomes o
  join veto.intelligence_assessments a on a.assessment_id=o.assessment_id
  where a.mission_id=p_mission_id
  order by o.observed_at desc,o.created_at desc
  limit 1;

  update public.veto_fio_workspace_latest
  set verified_outcomes=coalesce(v_verified,0),
      useful_outcomes=coalesce(v_useful,0),
      false_alarms=coalesce(v_false,0),
      unresolved_outcomes=coalesce(v_unresolved,0),
      latest_outcome_classification=v_latest.classification,
      latest_outcome_horizon=v_latest.horizon,
      latest_outcome_materiality=v_latest.materiality,
      latest_outcome_at=v_latest.observed_at,
      updated_at=now()
  where mission_id=p_mission_id;
end $$;

create or replace function veto.sync_fio_workspace_from_outcome()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
declare
  v_mission uuid;
begin
  select mission_id into v_mission
  from veto.intelligence_assessments
  where assessment_id=new.assessment_id;
  if v_mission is not null then
    perform veto.refresh_fio_workspace_outcomes(v_mission);
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_fio_workspace_outcome on veto.intelligence_outcomes;
create trigger trg_sync_fio_workspace_outcome
after insert or update on veto.intelligence_outcomes
for each row execute function veto.sync_fio_workspace_from_outcome();

-- Backfill summaries for existing owner-scoped missions.
do $$
declare r record;
begin
  for r in select mission_id from public.veto_fio_workspace_latest loop
    perform veto.refresh_fio_workspace_outcomes(r.mission_id);
  end loop;
end $$;

comment on function veto.refresh_fio_workspace_outcomes(uuid) is
  'Refreshes owner-visible FIO validation counters from immutable intelligence outcomes.';
