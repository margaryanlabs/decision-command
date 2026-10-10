-- H017 / RESUMABLE NEXT-EVENT RESEARCH 019
-- Records worker downtime as a ZERO-score censorship event rather than
-- making a favorable next-movement score from a later observation.
-- Core H017 protocol, source-class, model formulas and paper-only authority
-- do not change. No preregistration is created by this migration.

alter table veto.research_h017_outcomes
  drop constraint research_h017_outcomes_status_check;
alter table veto.research_h017_outcomes
  add constraint research_h017_outcomes_status_check
    check(status in ('SCORED','GAP_CENSORED','MISSED_WORKER_CENSORED'));

alter table veto.research_h017_outcomes
  drop constraint research_h017_outcomes_check1;
alter table veto.research_h017_outcomes
  add constraint research_h017_outcomes_check1 check(
     (status in ('GAP_CENSORED','MISSED_WORKER_CENSORED')
      and realized_abs_bps is null
      and baseline_error_bps2 is null
      and challenger_error_bps2 is null
      and delta_bps2 is null)
   or
     (status='SCORED'
      and realized_abs_bps>=0
      and baseline_error_bps2>=0
      and challenger_error_bps2>=0
      and delta_bps2 is not null));

create or replace function veto.research_h017_guard_outcome()
returns trigger
language plpgsql security invoker
set search_path=''
as $$
declare
  protocol_row record;
  frozen record;
  next_source record;
  seconds_apart double precision;
  expected_abs double precision;
  expected_baseline double precision;
  expected_challenger double precision;
  expected_delta double precision;
begin
  select source_run_key,preregistered_at
    into protocol_row
    from veto.research_h017_protocols
   where experiment_key=new.experiment_key;
  if not found then
    raise exception 'H017_OUTCOME_UNREGISTERED';
  end if;
  select reference_price,baseline_abs_bps,challenger_abs_bps
    into frozen
    from veto.research_h017_forecasts
   where experiment_key=new.experiment_key
     and forecast_ts=new.forecast_ts;
  if not found or new.forecast_ts<=protocol_row.preregistered_at then
    raise exception 'H017_OUTCOME_HAS_NO_PRECOMMITTED_FORECAST';
  end if;
  -- Require the IMMEDIATELY NEXT accepted observation for that source run:
  -- skipping a bad intervening observation would falsely flatter the model.
  select market_ts,reference_price
    into next_source
    from veto.research_forward_observations
   where run_key=protocol_row.source_run_key
     and market_ts>new.forecast_ts
   order by market_ts
   limit 1;
  if not found then
    raise exception 'H017_NO_NEXT_MARK_FOUND';
  end if;

  if new.status='MISSED_WORKER_CENSORED' then
    -- Worker was OFF/unavailable while the very next source observation
    -- passed. On restart, record a *zero-score* accountability event at
    -- the CURRENT source mark, never the earlier missed mark. Its goal is
    -- to unblock prospective collection without retroactive scoring.
    if new.outcome_ts<=next_source.market_ts
       or new.outcome_ts<>(
          select max(market_ts) from veto.research_forward_observations
           where run_key=protocol_row.source_run_key
       ) or new.realized_abs_bps is not null
       or new.baseline_error_bps2 is not null
       or new.challenger_error_bps2 is not null
       or new.delta_bps2 is not null then
      raise exception 'H017_INVALID_WORKER_MISSED_EVENT_CENSORSHIP';
    end if;
    new.recorded_at=clock_timestamp();
    return new;
  end if;

  if new.outcome_ts<>next_source.market_ts then
    raise exception 'H017_OUTCOME_NOT_THE_NEXT_OBSERVED_MARK';
  end if;
  seconds_apart=extract(epoch from new.outcome_ts-new.forecast_ts);
  if seconds_apart<60 or seconds_apart>150 then
    if new.status<>'GAP_CENSORED' or new.realized_abs_bps is not null
      or new.baseline_error_bps2 is not null
      or new.challenger_error_bps2 is not null
      or new.delta_bps2 is not null then
      raise exception 'H017_INVALID_CENSORSHIP';
    end if;
  else
    if new.status<>'SCORED' then
      raise exception 'H017_MISSING_ELIGIBLE_SCORE';
    end if;
    expected_abs=abs(ln(next_source.reference_price::double precision /
                        frozen.reference_price::double precision))*10000;
    expected_baseline=(expected_abs-frozen.baseline_abs_bps::double precision)^2;
    expected_challenger=(expected_abs-frozen.challenger_abs_bps::double precision)^2;
    expected_delta=expected_baseline-expected_challenger;
    if new.realized_abs_bps is null or new.baseline_error_bps2 is null
      or new.challenger_error_bps2 is null or new.delta_bps2 is null
      or abs(new.realized_abs_bps::double precision-expected_abs)>0.00001
      or abs(new.baseline_error_bps2::double precision-expected_baseline)>0.001
      or abs(new.challenger_error_bps2::double precision-expected_challenger)>0.001
      or abs(new.delta_bps2::double precision-expected_delta)>0.001 then
      raise exception 'H017_SCORED_OUTCOME_MATH_MISMATCH';
    end if;
  end if;
  new.recorded_at=clock_timestamp();
  return new;
end;
$$;


-- Public RPC remains a caller-rights wrapper around this restricted,
-- operator-published projection. Zero new table privileges are granted.
create or replace function veto_forward_projection.h017_public_snapshot()
returns jsonb language sql stable security definer set search_path=''
as $$
select jsonb_build_object(
  'schemaVersion',1,
  'experimentKey',p.experiment_key,'sourceRunKey',p.source_run_key,
  'protocol',p.protocol,'hypothesis',p.hypothesis,
  'symbol',p.symbol,'sourceClass',p.reference_class,
  'preregisteredAt',p.preregistered_at,
  'primaryMetric',p.primary_metric,'metricDirection','HIGHER_DELTA_FAVORS_CHALLENGER',
  'baselineWindow',p.baseline_window,'challengerWindow',p.challenger_window,
  'minScoredForecasts',p.min_scored_forecasts,'minObservationDays',p.min_observation_days,
  'sourceAuthenticity','NOT_INDEPENDENTLY_ATTESTED',
  'researchAuthority','NOT_VALIDATED',
  'liveTradingEnabled',false,
  'forecastCount',(select count(*) from veto.research_h017_forecasts f where f.experiment_key=p.experiment_key),
  'scoredCount',(select count(*) from veto.research_h017_outcomes o
    where o.experiment_key=p.experiment_key and o.status='SCORED'),
  'censoredCount',(select count(*) from veto.research_h017_outcomes o
    where o.experiment_key=p.experiment_key
      and o.status in ('GAP_CENSORED','MISSED_WORKER_CENSORED')),
  'missedWorkerCount',(select count(*) from veto.research_h017_outcomes o
    where o.experiment_key=p.experiment_key and o.status='MISSED_WORKER_CENSORED'),
  'meanBaselineSquaredErrorBps2',(select avg(o.baseline_error_bps2)
    from veto.research_h017_outcomes o where o.experiment_key=p.experiment_key and o.status='SCORED'),
  'meanChallengerSquaredErrorBps2',(select avg(o.challenger_error_bps2)
    from veto.research_h017_outcomes o where o.experiment_key=p.experiment_key and o.status='SCORED'),
  'observedDeltaBps2',(select avg(o.delta_bps2)
    from veto.research_h017_outcomes o where o.experiment_key=p.experiment_key and o.status='SCORED'),
  'lastForecastTs',(select max(f.forecast_ts) from veto.research_h017_forecasts f where f.experiment_key=p.experiment_key),
  'recentResults',coalesce((
    select jsonb_agg(jsonb_build_object(
      'forecastTs',z.forecast_ts,'outcomeTs',z.outcome_ts,
      'status',z.status,'actualAbsBps',z.realized_abs_bps,
      'baselineBps',z.baseline_abs_bps,
      'challengerBps',z.challenger_abs_bps,
      'deltaBps2',z.delta_bps2
    ) order by z.outcome_ts)
    from (
      select o.forecast_ts,o.outcome_ts,o.status,o.realized_abs_bps,
          f.baseline_abs_bps,f.challenger_abs_bps,o.delta_bps2
      from veto.research_h017_outcomes o
      join veto.research_h017_forecasts f using(experiment_key,forecast_ts)
      where o.experiment_key=p.experiment_key
      order by o.outcome_ts desc limit 120
    ) z
  ),'[]'::jsonb),
  'lastFrozenForecast',(
    select jsonb_build_object('forecastTs',f.forecast_ts,'referencePrice',f.reference_price,
      'baselineBps',f.baseline_abs_bps,'challengerBps',f.challenger_abs_bps)
    from veto.research_h017_forecasts f
    where f.experiment_key=p.experiment_key order by f.forecast_ts desc limit 1)
)
from veto.research_h017_protocols p
join veto.research_forward_runs r on r.run_key=p.source_run_key
where p.public_release=true and r.publish_public=true
order by p.preregistered_at desc
limit 1;
$$;
comment on table veto.research_h017_outcomes is
'Append-only, source-bound H017 one-step outcomes. GAP_CENSORED = next mark outside 60-150s; MISSED_WORKER_CENSORED = prospective worker absent when immediate next market mark arrived; neither contributes to squared-error metrics.';
