-- AF-A001 (exploratory preregistration stored 2026-10-10 12:23:42 UTC)
-- Existing VETO historical backtest REPORT RECORDS only.
-- No trading orders, no unique-independent-trial claim.
-- The query is read-only and fixed: no user-provided SQL, no private decisions.
-- Temporal overlap is descriptive and makes naive p-values invalid.
with base as (
 select id,model_version,created_at,start_ts,end_ts,
   (metrics->'edge'->'enter'->>'n')::integer as enter_n,
   (metrics->'edge'->>'wait_count')::integer as wait_n,
   (metrics->'edge'->>'total_observations')::integer as observed_n,
   metrics->'walk_forward'->>'verdict' as walk_forward_verdict,
   metrics->'walk_forward'->'reasons' ? 'INSUFFICIENT_ENTER_SAMPLE' as insufficient_enter
 from veto.backtest_runs
 where status='completed'
   and created_at < '2026-10-10T12:25:00Z'::timestamptz
   and model_version in ('admission-v0.2','admission-v0.3-empirical-edge')
), adjacent as (
 select *,
   lag(start_ts) over (partition by model_version order by created_at,id) as prior_start,
   lag(end_ts) over (partition by model_version order by created_at,id) as prior_end
 from base
), scored as (
 select *,
   case when prior_start is not null and end_ts>start_ts
   then greatest(0,extract(epoch from least(end_ts,prior_end)-greatest(start_ts,prior_start)))
   / nullif(extract(epoch from end_ts-start_ts),0)
   else null end as preceding_overlap_fraction
 from adjacent
)
select model_version,
 count(*)::integer as backtest_records,
 count(*) filter (where enter_n=0)::integer as zero_enter_records,
 round(100.0*count(*) filter(where enter_n=0)/nullif(count(*),0),2) as zero_enter_pct,
 count(*) filter (where wait_n>observed_n/2.0)::integer as wait_dominant_records,
 round(100.0*count(*) filter(where wait_n>observed_n/2.0)/nullif(count(*),0),2) as wait_dominant_pct,
 count(*) filter(where walk_forward_verdict='WATCH')::integer as watch_reports,
 count(*) filter(where walk_forward_verdict='DISQUALIFIED')::integer as disqualified_reports,
 count(*) filter(where insufficient_enter)::integer as insufficient_enter_reports,
 count(distinct start_ts)::integer as distinct_window_starts,
 round((percentile_cont(0.5) within group (order by preceding_overlap_fraction))::numeric,3)
     as median_adjacent_overlap_fraction,
 round(100.0*count(*) filter(where preceding_overlap_fraction>=0.5)
    /nullif(count(*) filter(where preceding_overlap_fraction is not null),0),2)
     as adjacent_windows_overlap_50pct_plus
from scored
group by model_version
order by model_version;
