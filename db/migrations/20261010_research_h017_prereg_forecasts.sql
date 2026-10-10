-- Financial Frontier H017 / PROSPECTIVE RESEARCH PROTOCOL V1
-- A NEW, independently versioned hypothesis. This is NOT a production
-- strategy, E0/E1/E2 validation, executable market forecast or signal.
-- Operator creates the preregistered row AFTER code/migration review.
-- No historical bars may become prospective predictions.
create schema if not exists veto;

create table if not exists veto.research_h017_protocols (
  experiment_key text primary key check(length(experiment_key) between 12 and 100),
  source_run_key text not null references veto.research_forward_runs(run_key) on delete restrict,
  protocol text not null check(protocol='financial-frontier-h017-v1'),
  hypothesis text not null check(hypothesis='H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32'),
  symbol text not null default 'BTC' check(symbol='BTC'),
  reference_class text not null default 'VETO_FEATURE_SNAPSHOTS_UNVERIFIED'
    check(reference_class='VETO_FEATURE_SNAPSHOTS_UNVERIFIED'),
  baseline_window integer not null default 32 check(baseline_window=32),
  challenger_window integer not null default 8 check(challenger_window=8),
  min_eligible_gap_seconds integer not null default 60 check(min_eligible_gap_seconds=60),
  max_eligible_gap_seconds integer not null default 150 check(max_eligible_gap_seconds=150),
  min_scored_forecasts integer not null default 1000 check(min_scored_forecasts=1000),
  min_observation_days integer not null default 7 check(min_observation_days=7),
  primary_metric text not null default 'PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS'
    check(primary_metric='PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS'),
  outcome_rule text not null default 'MSE_DELTA_BASELINE_MINUS_CHALLENGER'
    check(outcome_rule='MSE_DELTA_BASELINE_MINUS_CHALLENGER'),
  hypothesis_class text not null default 'EXPLORATORY_PROSPECTIVE'
    check(hypothesis_class='EXPLORATORY_PROSPECTIVE'),
  paper_only boolean not null default true check(paper_only=true),
  public_release boolean not null default false,
  preregistered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint unique_h017_source_run unique(source_run_key),
  constraint forward_h017_experiment_source check(experiment_key <> source_run_key)
);
-- No update/delete, including toggling publish status. Publication is chosen
-- by operator BEFORE first forecast; registration can never be rewritten.
create trigger research_h017_protocol_immutable
  before update or delete on veto.research_h017_protocols
  for each row execute function veto.research_forward_deny_history_mutation();

create table if not exists veto.research_h017_forecasts(
  experiment_key text not null references veto.research_h017_protocols(experiment_key) on delete restrict,
  forecast_ts timestamptz not null,
  reference_price numeric(30,12) not null check(reference_price>0),
  baseline_abs_bps numeric(24,12) not null check(baseline_abs_bps>=0),
  challenger_abs_bps numeric(24,12) not null check(challenger_abs_bps>=0),
  protocol text not null default 'financial-frontier-h017-v1'
    check(protocol='financial-frontier-h017-v1'),
  inserted_at timestamptz not null default now(),
  primary key(experiment_key,forecast_ts)
);
create index if not exists research_h017_forecasts_recent_idx
  on veto.research_h017_forecasts(experiment_key,forecast_ts desc);
create trigger research_h017_forecasts_immutable
  before update or delete on veto.research_h017_forecasts
  for each row execute function veto.research_forward_deny_history_mutation();

create table if not exists veto.research_h017_outcomes(
  experiment_key text not null,
  forecast_ts timestamptz not null,
  outcome_ts timestamptz not null,
  status text not null check(status in ('SCORED','GAP_CENSORED')),
  realized_abs_bps numeric(24,12),
  baseline_error_bps2 numeric(30,12),
  challenger_error_bps2 numeric(30,12),
  delta_bps2 numeric(30,12),
  recorded_at timestamptz not null default now(),
  primary key(experiment_key,forecast_ts),
  foreign key(experiment_key,forecast_ts)
    references veto.research_h017_forecasts(experiment_key,forecast_ts) on delete restrict,
  check(outcome_ts>forecast_ts),
  check((status='GAP_CENSORED' and realized_abs_bps is null
      and baseline_error_bps2 is null and challenger_error_bps2 is null
      and delta_bps2 is null)
    or(status='SCORED' and realized_abs_bps>=0
      and baseline_error_bps2>=0 and challenger_error_bps2>=0
      and delta_bps2 is not null))
);
create index if not exists research_h017_outcomes_recent_idx
  on veto.research_h017_outcomes(experiment_key,outcome_ts desc);
create trigger research_h017_outcomes_immutable
  before update or delete on veto.research_h017_outcomes
  for each row execute function veto.research_forward_deny_history_mutation();

alter table veto.research_h017_protocols enable row level security;
alter table veto.research_h017_forecasts enable row level security;
alter table veto.research_h017_outcomes enable row level security;
revoke all on veto.research_h017_protocols,veto.research_h017_forecasts,
  veto.research_h017_outcomes from public,anon,authenticated;
-- Only the existing trusted worker can inspect frozen protocol / insert
-- forecasts and outcomes, WITHOUT permissions to modify archived events.
grant select on veto.research_h017_protocols to veto_worker;
grant select,insert on veto.research_h017_forecasts,veto.research_h017_outcomes to veto_worker;
create policy research_h017_protocols_worker_select on veto.research_h017_protocols
  for select to veto_worker using(true);
create policy research_h017_forecasts_worker_select on veto.research_h017_forecasts
  for select to veto_worker using(true);
create policy research_h017_forecasts_worker_insert on veto.research_h017_forecasts
  for insert to veto_worker with check(true);
create policy research_h017_outcomes_worker_select on veto.research_h017_outcomes
  for select to veto_worker using(true);
create policy research_h017_outcomes_worker_insert on veto.research_h017_outcomes
  for insert to veto_worker with check(true);

-- Internal aggregation only. Public access requires PRE-selected publication
-- and is bounded to a single public, explicitly preregistered hypothesis.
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
    where o.experiment_key=p.experiment_key and o.status='GAP_CENSORED'),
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
revoke all on function veto_forward_projection.h017_public_snapshot() from public,anon,authenticated;
grant execute on function veto_forward_projection.h017_public_snapshot() to anon,authenticated;
create or replace function public.veto_research_h017_public_snapshot()
returns jsonb language sql stable security invoker set search_path=''
as $$select veto_forward_projection.h017_public_snapshot();$$;
revoke all on function public.veto_research_h017_public_snapshot() from public,anon,authenticated;
grant execute on function public.veto_research_h017_public_snapshot() to anon,authenticated;
comment on function public.veto_research_h017_public_snapshot() is
'RESEARCH-ONLY H017 future-volatility test, immutable published preregistration, no live trading or statistical scientific certification.';
