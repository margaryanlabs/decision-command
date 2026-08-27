-- V151: Post-promotion probation ledger.
-- Every executed remediation playbook promotion enters a 7d/30d observed probation.
-- 7d uses 24h remediation-effectiveness evidence; 30d uses 168h evidence.
-- Probation can recommend rollback review but never mutates the champion registry automatically.

create table if not exists veto.remediation_promotion_probations (
  probation_id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references veto.remediation_playbook_promotion_requests(request_id) on delete restrict,
  experiment_id uuid not null references veto.remediation_experiments(experiment_id) on delete restrict,
  problem_class text not null,
  previous_champion_id text not null,
  new_champion_id text not null,
  started_at timestamptz not null,
  status text not null default 'ACTIVE' check(status in ('ACTIVE','WATCH','ROLLBACK_REVIEW','COMPLETED','ROLLED_BACK')),
  baseline_24h jsonb not null default '{}'::jsonb,
  baseline_168h jsonb not null default '{}'::jsonb,
  min_7d_cases integer not null default 10 check(min_7d_cases between 5 and 500),
  min_30d_cases integer not null default 20 check(min_30d_cases between 10 and 1000),
  watch_effectiveness_drop numeric not null default 0.08 check(watch_effectiveness_drop between 0 and 1),
  rollback_effectiveness_drop numeric not null default 0.15 check(rollback_effectiveness_drop between 0 and 1),
  watch_regression_increase numeric not null default 0.05 check(watch_regression_increase between 0 and 1),
  rollback_regression_increase numeric not null default 0.10 check(rollback_regression_increase between 0 and 1),
  watch_recovery_slowdown_hours numeric not null default 24 check(watch_recovery_slowdown_hours >= 0),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  rollback_review_opened_at timestamptz,
  methodology_version text not null default 'post-promotion-probation-v1',
  check(previous_champion_id <> new_champion_id)
);

create index if not exists remediation_probation_status_idx
  on veto.remediation_promotion_probations(status,started_at desc);

create unique index if not exists remediation_one_open_probation_per_problem_idx
  on veto.remediation_promotion_probations(problem_class)
  where status in ('ACTIVE','WATCH','ROLLBACK_REVIEW');

create table if not exists veto.remediation_promotion_probation_observations (
  observation_id uuid primary key default gen_random_uuid(),
  probation_id uuid not null references veto.remediation_promotion_probations(probation_id) on delete cascade,
  observed_at timestamptz not null default now(),
  horizon_days integer not null check(horizon_days in (7,30)),
  evidence_horizon_hours integer not null check(evidence_horizon_hours in (24,168)),
  evaluated_cases integer not null default 0,
  effectiveness_rate numeric,
  regression_rate numeric,
  median_recovery_hours numeric,
  baseline_evaluated_cases integer not null default 0,
  baseline_effectiveness_rate numeric,
  baseline_regression_rate numeric,
  baseline_median_recovery_hours numeric,
  effectiveness_delta numeric,
  regression_delta numeric,
  recovery_hours_delta numeric,
  state text not null check(state in ('PENDING_EVIDENCE','ON_TRACK','WATCH','ROLLBACK_REVIEW')),
  reasons jsonb not null default '[]'::jsonb,
  evidence_complete boolean not null default false,
  methodology_version text not null default 'post-promotion-probation-v1',
  unique(probation_id,horizon_days,methodology_version)
);

create index if not exists remediation_probation_observation_lookup_idx
  on veto.remediation_promotion_probation_observations(probation_id,horizon_days,observed_at desc);

alter table veto.remediation_promotion_probations enable row level security;
alter table veto.remediation_promotion_probation_observations enable row level security;
revoke all on veto.remediation_promotion_probations from anon,authenticated;
revoke all on veto.remediation_promotion_probation_observations from anon,authenticated;

create or replace function veto.guard_remediation_promotion_probation()
returns trigger
language plpgsql
set search_path=veto,public
as $$
begin
  if new.state='EXECUTED' and old.state is distinct from new.state then
    if exists(
      select 1 from veto.remediation_promotion_probations p
      where p.problem_class=new.problem_class
        and p.status in ('ACTIVE','WATCH','ROLLBACK_REVIEW')
    ) then
      raise exception 'active post-promotion probation blocks another promotion for %',new.problem_class;
    end if;
  end if;
  return new;
end;
$$;

create or replace function veto.capture_remediation_promotion_probation()
returns trigger
language plpgsql
set search_path=veto,public
as $$
declare
  b24 jsonb;
  b168 jsonb;
begin
  if new.state <> 'EXECUTED' or old.state = 'EXECUTED' then
    return new;
  end if;

  select jsonb_build_object(
    'evaluated_cases',count(*) filter(where x.evidence_complete),
    'effectiveness_rate',case when count(*) filter(where x.evidence_complete)>0 then
      count(*) filter(where x.evidence_complete and x.status in ('EFFECTIVE','PARTIALLY_EFFECTIVE'))::numeric /
      count(*) filter(where x.evidence_complete) end,
    'regression_rate',case when count(*) filter(where x.evidence_complete)>0 then
      count(*) filter(where x.evidence_complete and x.status='REGRESSED')::numeric /
      count(*) filter(where x.evidence_complete) end,
    'median_recovery_hours',percentile_cont(0.5) within group(order by x.recovery_hours)
      filter(where x.evidence_complete and x.recovery_hours is not null),
    'evidence_horizon_hours',24,
    'frozen_at',coalesce(new.executed_at,now()),
    'methodology_version','remediation-effectiveness-v1'
  ) into b24
  from veto.enterprise_remediation_effectiveness x
  where x.playbook_id=new.from_playbook_id
    and x.horizon_hours=24
    and x.methodology_version='remediation-effectiveness-v1';

  select jsonb_build_object(
    'evaluated_cases',count(*) filter(where x.evidence_complete),
    'effectiveness_rate',case when count(*) filter(where x.evidence_complete)>0 then
      count(*) filter(where x.evidence_complete and x.status in ('EFFECTIVE','PARTIALLY_EFFECTIVE'))::numeric /
      count(*) filter(where x.evidence_complete) end,
    'regression_rate',case when count(*) filter(where x.evidence_complete)>0 then
      count(*) filter(where x.evidence_complete and x.status='REGRESSED')::numeric /
      count(*) filter(where x.evidence_complete) end,
    'median_recovery_hours',percentile_cont(0.5) within group(order by x.recovery_hours)
      filter(where x.evidence_complete and x.recovery_hours is not null),
    'evidence_horizon_hours',168,
    'frozen_at',coalesce(new.executed_at,now()),
    'methodology_version','remediation-effectiveness-v1'
  ) into b168
  from veto.enterprise_remediation_effectiveness x
  where x.playbook_id=new.from_playbook_id
    and x.horizon_hours=168
    and x.methodology_version='remediation-effectiveness-v1';

  insert into veto.remediation_promotion_probations(
    request_id,experiment_id,problem_class,previous_champion_id,new_champion_id,
    started_at,baseline_24h,baseline_168h
  ) values(
    new.request_id,new.experiment_id,new.problem_class,new.from_playbook_id,new.to_playbook_id,
    coalesce(new.executed_at,now()),coalesce(b24,'{}'::jsonb),coalesce(b168,'{}'::jsonb)
  ) on conflict(request_id) do nothing;

  return new;
end;
$$;

drop trigger if exists remediation_promotion_probation_guard_before_execute on veto.remediation_playbook_promotion_requests;
create trigger remediation_promotion_probation_guard_before_execute
before update of state on veto.remediation_playbook_promotion_requests
for each row
when (new.state='EXECUTED' and old.state is distinct from new.state)
execute function veto.guard_remediation_promotion_probation();

drop trigger if exists remediation_promotion_probation_after_execute on veto.remediation_playbook_promotion_requests;
create trigger remediation_promotion_probation_after_execute
after update of state on veto.remediation_playbook_promotion_requests
for each row
when (new.state='EXECUTED' and old.state is distinct from new.state)
execute function veto.capture_remediation_promotion_probation();

comment on table veto.remediation_promotion_probations is
  'Observed 7d/30d post-promotion probation. Adverse evidence opens human rollback review; never rolls back automatically.';
comment on table veto.remediation_promotion_probation_observations is
  'Leakage-safe post-promotion observations comparing the new champion with baselines frozen at promotion execution.';
