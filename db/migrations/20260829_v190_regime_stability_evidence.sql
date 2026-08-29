-- V190: advisory temporal regime-stability evidence.
--
-- The current regime remains the V189 `regime-prob-v1` projection. This layer
-- only records whether successive projections are stable, ambiguous, a possible
-- transition, or separated by a data gap. It has no regime/risk/execution authority.

begin;

create table if not exists veto.regime_stability_assessments (
  id bigint generated always as identity primary key,
  instrument_id text not null,
  assessed_at timestamptz not null default now(),
  previous_observed_at timestamptz,
  current_observed_at timestamptz not null,
  previous_primary_regime text,
  current_primary_regime text not null,
  current_confidence numeric not null check(current_confidence >= 0 and current_confidence <= 100),
  top_probability numeric not null check(top_probability >= 0 and top_probability <= 100),
  runner_up_probability numeric not null check(runner_up_probability >= 0 and runner_up_probability <= 100),
  top_separation numeric not null check(top_separation >= 0 and top_separation <= 100),
  probability_l1_delta numeric,
  persistence_count integer not null check(persistence_count >= 1),
  state text not null check(state in ('CONFIRMED','TRANSITION_CANDIDATE','AMBIGUOUS','DATA_GAP')),
  reasons jsonb not null default '[]'::jsonb check(jsonb_typeof(reasons) = 'array'),
  regime_model_version text not null,
  projection_version text not null,
  methodology_version text not null default 'regime-stability-v1',
  grants_regime_override_authority boolean not null default false check(grants_regime_override_authority = false),
  grants_risk_authority boolean not null default false check(grants_risk_authority = false),
  grants_execution_authority boolean not null default false check(grants_execution_authority = false)
);

create index if not exists regime_stability_instrument_time_idx
  on veto.regime_stability_assessments(instrument_id, current_observed_at desc);
create index if not exists regime_stability_state_time_idx
  on veto.regime_stability_assessments(state, current_observed_at desc);

alter table veto.regime_stability_assessments enable row level security;
revoke all on veto.regime_stability_assessments from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select on veto.regime_stability_assessments to veto_intelligence_runtime;
    drop policy if exists runtime_read_regime_stability on veto.regime_stability_assessments;
    create policy runtime_read_regime_stability on veto.regime_stability_assessments
      for select to veto_intelligence_runtime using (true);
  end if;
end
$runtime_access$;

create or replace function veto.record_regime_stability_assessment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, veto
as $$
declare
  v_top numeric := 0;
  v_runner numeric := 0;
  v_separation numeric := 0;
  v_l1 numeric := null;
  v_gap_seconds numeric := null;
  v_previous_count integer := 0;
  v_persistence integer := 1;
  v_state text := 'DATA_GAP';
  v_reasons jsonb := '["NO_PRIOR_REGIME_OBSERVATION"]'::jsonb;
begin
  -- A replay of the exact same latest observation is not a new temporal sample.
  -- V189 already prevents older observations from replacing the projection.
  if tg_op = 'UPDATE' and new.observed_at <= old.observed_at then
    return new;
  end if;

  select coalesce(max(case when rn=1 then probability end),0),
         coalesce(max(case when rn=2 then probability end),0)
    into v_top, v_runner
  from (
    select value::numeric as probability,
           row_number() over(order by value::numeric desc) as rn
    from jsonb_each_text(new.probabilities)
  ) ranked
  where rn <= 2;
  v_separation := greatest(0, v_top - v_runner);

  if tg_op = 'UPDATE' then
    v_gap_seconds := extract(epoch from (new.observed_at - old.observed_at));

    select coalesce(sum(abs(
             coalesce((new.probabilities ->> keys.key)::numeric,0)
             - coalesce((old.probabilities ->> keys.key)::numeric,0)
           )),0)
      into v_l1
    from (
      select jsonb_object_keys(new.probabilities) as key
      union
      select jsonb_object_keys(old.probabilities) as key
    ) keys;

    select coalesce((
      select a.persistence_count
      from veto.regime_stability_assessments a
      where a.instrument_id = new.instrument_id
      order by a.current_observed_at desc, a.id desc
      limit 1
    ),0) into v_previous_count;

    if old.primary_regime = new.primary_regime then
      v_persistence := v_previous_count + 1;
    else
      v_persistence := 1;
    end if;

    if v_gap_seconds > 30 then
      v_state := 'DATA_GAP';
      v_reasons := '["REGIME_OBSERVATION_GAP"]'::jsonb;
    elsif new.confidence < 60 and v_separation < 10 then
      v_state := 'AMBIGUOUS';
      v_reasons := '["LOW_REGIME_CONFIDENCE","LOW_TOP_REGIME_SEPARATION"]'::jsonb;
    elsif new.confidence < 60 then
      v_state := 'AMBIGUOUS';
      v_reasons := '["LOW_REGIME_CONFIDENCE"]'::jsonb;
    elsif v_separation < 10 then
      v_state := 'AMBIGUOUS';
      v_reasons := '["LOW_TOP_REGIME_SEPARATION"]'::jsonb;
    elsif old.primary_regime = new.primary_regime then
      v_state := 'CONFIRMED';
      v_reasons := '["PRIMARY_REGIME_PERSISTED"]'::jsonb;
    else
      v_state := 'TRANSITION_CANDIDATE';
      v_reasons := '["PRIMARY_REGIME_CHANGED"]'::jsonb;
    end if;
  end if;

  insert into veto.regime_stability_assessments(
    instrument_id,previous_observed_at,current_observed_at,
    previous_primary_regime,current_primary_regime,current_confidence,
    top_probability,runner_up_probability,top_separation,probability_l1_delta,
    persistence_count,state,reasons,regime_model_version,projection_version
  ) values (
    new.instrument_id,
    case when tg_op='UPDATE' then old.observed_at else null end,
    new.observed_at,
    case when tg_op='UPDATE' then old.primary_regime else null end,
    new.primary_regime,new.confidence,
    v_top,v_runner,v_separation,v_l1,
    v_persistence,v_state,v_reasons,new.regime_model_version,new.projection_version
  );
  return new;
end
$$;

revoke all on function veto.record_regime_stability_assessment() from public,anon,authenticated;

drop trigger if exists trg_record_regime_stability on veto.regime_snapshots;
create trigger trg_record_regime_stability
after insert or update on veto.regime_snapshots
for each row execute function veto.record_regime_stability_assessment();

comment on table veto.regime_stability_assessments is
  'Append-only advisory temporal stability evidence over the canonical V189 regime projection. Never overrides regime, risk, model weights, Bot Control, or execution authority.';

commit;
