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


comment on table veto.research_h017_outcomes is
'Append-only, source-bound H017 one-step outcomes. GAP_CENSORED = next mark outside 60-150s; MISSED_WORKER_CENSORED = prospective worker absent when immediate next market mark arrived; neither contributes to squared-error metrics.';
