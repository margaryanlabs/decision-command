-- FINANCIAL FRONTIER H017 / OBSERVATION-BOUND EVIDENCE INTEGRITY 018
-- Additive security/checkpoint hardening. Existing H017 tables keep their
-- private RLS and append-only histories. This does not start H017 collection.
--
-- All new registrations are timestamped by the DB server, not by a caller.
-- Every frozen forecast is bound to an actual ACCEPTED Forward Paper BTC mark.
-- Each scored/censored outcome is bound to the exact NEXT accepted source mark.
-- A plausible-looking scientific result cannot be inserted without its source
-- observation or with a fabricated error/delta.
--
-- Privileged PostgreSQL administrators can still modify systems; this is
-- anti-accidental-tampering/audit quality, not external timestamp attestation.

create or replace function veto.research_h017_guard_registration()
returns trigger
language plpgsql security invoker
set search_path=''
as $$
declare
  origin record;
begin
  select symbol,status into origin
    from veto.research_forward_runs
   where run_key=new.source_run_key;
  if not found or origin.symbol<>'BTC' or origin.status<>'ACTIVE' then
    raise exception 'H017_REQUIRES_ACTIVE_BTC_SOURCE';
  end if;
  -- The only trustworthy precommit time is the server insert timestamp.
  -- Ignore caller-provided dates; no backdating or leap-ahead registration.
  new.preregistered_at=clock_timestamp();
  new.created_at=new.preregistered_at;
  return new;
end;
$$;

drop trigger if exists research_h017_register_at_db_clock
  on veto.research_h017_protocols;
create trigger research_h017_register_at_db_clock
before insert on veto.research_h017_protocols
for each row execute function veto.research_h017_guard_registration();

create or replace function veto.research_h017_guard_forecast()
returns trigger
language plpgsql security invoker
set search_path=''
as $$
declare
  protocol_row record;
  source_mark numeric;
  last_frozen_ts timestamptz;
begin
  select source_run_key,preregistered_at,protocol,symbol
    into protocol_row
    from veto.research_h017_protocols
   where experiment_key=new.experiment_key;
  if not found or protocol_row.protocol<>'financial-frontier-h017-v1'
    or protocol_row.symbol<>'BTC' or new.protocol<>protocol_row.protocol then
    raise exception 'H017_FORECAST_PROTOCOL_UNREGISTERED';
  end if;
  if new.forecast_ts<=protocol_row.preregistered_at then
    raise exception 'H017_FORECAST_PRECEDED_REGISTRATION';
  end if;
  select reference_price into source_mark
    from veto.research_forward_observations
   where run_key=protocol_row.source_run_key
     and market_ts=new.forecast_ts;
  if source_mark is null then
    raise exception 'H017_FORECAST_NOT_A_RECORDED_SOURCE_EVENT';
  end if;
  if abs(source_mark-new.reference_price)>0.00000010 then
    raise exception 'H017_FORECAST_REFERENCE_PRICE_MISMATCH';
  end if;
  select max(forecast_ts) into last_frozen_ts
    from veto.research_h017_forecasts
   where experiment_key=new.experiment_key;
  if last_frozen_ts is not null and new.forecast_ts<=last_frozen_ts then
    raise exception 'H017_NON_MONOTONIC_FROZEN_FORECAST';
  end if;
  new.inserted_at=clock_timestamp();
  return new;
end;
$$;

drop trigger if exists research_h017_forecast_source_integrity
  on veto.research_h017_forecasts;
create trigger research_h017_forecast_source_integrity
before insert on veto.research_h017_forecasts
for each row execute function veto.research_h017_guard_forecast();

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
  if not found or new.outcome_ts<>next_source.market_ts then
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

drop trigger if exists research_h017_outcome_source_integrity
  on veto.research_h017_outcomes;
create trigger research_h017_outcome_source_integrity
before insert on veto.research_h017_outcomes
for each row execute function veto.research_h017_guard_outcome();

comment on table veto.research_h017_outcomes is
'H017 prospective, source-bound, next-observation-only immutable scientific evidence. SQL independently rechecks modeled arithmetic; not independently authenticated exchange execution.';
