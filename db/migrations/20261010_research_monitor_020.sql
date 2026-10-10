-- VETO Research Monitor 020: inspectable, operator-approved research health.
-- READ-ONLY. Nothing in this migration creates or publishes a research run,
-- alters any trading authority, touches broker credentials or schedules work.
-- All source and model tables stay private under existing RLS.
--
-- Database queries intentionally cap the expensive per-mark reconciliation to
-- last 120 accepted forward observations. Whole-ledger row COUNTS are shown
-- separately and must never be misrepresented as whole-ledger arithmetic audit.

create or replace function veto_forward_projection.research_monitor_snapshot()
returns jsonb language sql stable security definer set search_path=''
as $monitor$
with published as (
    select r.*
      from veto.research_forward_runs r
     where r.publish_public=true
     order by r.precommitted_at desc, r.run_key
     limit 1
),
base as (
 select r.*,
   (select count(*)::int from veto.research_forward_observations o
      where o.run_key=r.run_key) actual_observations,
   (select count(*)::int from veto.research_forward_models m
      where m.run_key=r.run_key) model_count,
   (select count(*)::int from veto.research_forward_equity_points e
      where e.run_key=r.run_key) total_equity_points,
   (select count(*)::int from veto.research_forward_fills f
      where f.run_key=r.run_key) total_modeled_fills,
   (select max(o.market_ts) from veto.research_forward_observations o
      where o.run_key=r.run_key) actual_last_market_ts
 from published r
),
recent as (
 select b.run_key, q.market_ts, q.received_at,
        q.age_at_observation_seconds,
        (select count(*)::int from veto.research_forward_equity_points e
         where e.run_key=b.run_key and e.market_ts=q.market_ts) equity_rows,
        (select count(*)::int from veto.research_forward_equity_points e
         where e.run_key=b.run_key and e.market_ts=q.market_ts
           and abs(e.equity_usd-(e.cash_usd+e.virtual_exposure_usd))
                > greatest(0.02::numeric,abs(e.equity_usd)*0.000001::numeric)
        ) broken_equity_rows
 from base b
 cross join lateral(
   select market_ts,received_at,age_at_observation_seconds
   from veto.research_forward_observations o
   where o.run_key=b.run_key
   order by o.market_ts desc limit 120
 ) q
),
chronological as (
 select *,extract(epoch from (market_ts-lag(market_ts) over(order by market_ts))) as gap_seconds
 from recent
),
quality as (
 select count(*)::int displayed,
   count(*) filter(where gap_seconds>240)::int gaps_over_240s,
   max(gap_seconds) largest_gap_seconds,
   count(*) filter(where age_at_observation_seconds<0)::int negative_source_clocks,
   count(*) filter(where equity_rows<>(select model_count from base))::int incomplete_mark_sets,
   coalesce(sum(broken_equity_rows),0)::int mismatched_accounts,
   percentile_cont(0.5) within group(order by age_at_observation_seconds::double precision)
      as median_source_clock_delta_seconds
 from chronological
),
latest_model as (
 select count(*)::int bad_current_accounts
 from base b
 join veto.research_forward_models m on m.run_key=b.run_key
 left join veto.research_forward_equity_points e
   on e.run_key=m.run_key and e.strategy=m.strategy
      and e.market_ts=b.last_market_ts
 left join veto.research_forward_observations o
   on o.run_key=b.run_key and o.market_ts=b.last_market_ts
 where e.market_ts is null or o.market_ts is null
       or abs((m.cash_usd+m.quantity*o.reference_price)-e.equity_usd)
           > greatest(0.02::numeric,abs(e.equity_usd)*0.000001::numeric)
),
public_h017 as (
 select p.experiment_key,
   (select count(*)::int from veto.research_h017_forecasts f
     where f.experiment_key=p.experiment_key) forecast_count,
   (select count(*)::int from veto.research_h017_outcomes o
     where o.experiment_key=p.experiment_key and o.status='SCORED') scored_count,
   (select count(*)::int from veto.research_h017_outcomes o
     where o.experiment_key=p.experiment_key and o.status='MISSED_WORKER_CENSORED') missed_count
 from base b
 join veto.research_h017_protocols p on p.source_run_key=b.run_key
 where p.public_release=true
 order by p.preregistered_at desc limit 1
)
select jsonb_build_object(
  'schemaVersion',1,'protocol','veto-research-monitor-020',
  'researchAuthority','NOT_VALIDATED',
  'dataAuthenticity','UNVERIFIED_CANONICAL_FEATURE',
  'tradingEnabled',false,
  'serverTime',now(),
  'runKey',b.run_key,'symbol',b.symbol,'status',b.status,
  'precommittedAt',b.precommitted_at,
  'lastMarketTs',b.last_market_ts,
  'lastReceivedAt',b.last_received_at,
  'actualLastMarketTs',b.actual_last_market_ts,
  'reportedObservations',b.observation_count,
  'storedObservations',b.actual_observations,
  'modelCount',b.model_count,
  'expectedEquityPoints',(b.observation_count*b.model_count),
  'actualEquityPoints',b.total_equity_points,
  'modeledFills',b.total_modeled_fills,
  'displayedWindowCount',q.displayed,
  'samplingGapsOver240Seconds',q.gaps_over_240s,
  'largestSamplingGapSeconds',q.largest_gap_seconds,
  'negativeSourceClockCount',q.negative_source_clocks,
  'medianSourceClockDeltaSeconds',q.median_source_clock_delta_seconds,
  'incompleteMarkSets',q.incomplete_mark_sets,
  'mismatchedEquityRowsInWindow',q.mismatched_accounts,
  'latestAccountMismatchCount',lm.bad_current_accounts,
  'recentWindow',coalesce((
    select jsonb_agg(jsonb_build_object(
      'marketTs',t.market_ts,
      'sourceClockDeltaSeconds',t.age_at_observation_seconds,
      'gapSeconds',t.gap_seconds,
      'accountPoints',t.equity_rows,
      'accountMismatches',t.broken_equity_rows
    ) order by t.market_ts)
    from chronological t
  ),'[]'::jsonb),
  'publishedHypothesis',(
    select jsonb_build_object(
      'experimentKey',h.experiment_key,
      'forecasts',h.forecast_count,
      'scored',h.scored_count,
      'missedWorkerEvents',h.missed_count,
      'researchAuthority','NOT_VALIDATED'
    ) from public_h017 h
  )
)
from base b cross join quality q cross join latest_model lm;
$monitor$;

-- Security: no raw-table browser grants. Public access is to THIS bounded,
-- previously operator-approved, read-only summary projection only.
revoke all on function veto_forward_projection.research_monitor_snapshot()
  from public,anon,authenticated;
grant execute on function veto_forward_projection.research_monitor_snapshot()
  to anon,authenticated;

create or replace function public.veto_research_monitor_public_snapshot()
returns jsonb language sql stable security invoker set search_path=''
as $wrapper$
  select veto_forward_projection.research_monitor_snapshot();
$wrapper$;

revoke all on function public.veto_research_monitor_public_snapshot()
  from public,anon,authenticated;
grant execute on function public.veto_research_monitor_public_snapshot()
  to anon,authenticated;

comment on function public.veto_research_monitor_public_snapshot() is
'Public, operator-approved research monitoring snapshot: source freshness, full count reconciliation and bounded latest-120 event integrity. NOT proof of trades, independence or scientific alpha.';
