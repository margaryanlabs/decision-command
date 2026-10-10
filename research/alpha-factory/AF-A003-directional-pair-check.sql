-- AF-A003 / frozen read-only directional pair check.
-- 1000 newest v0.3 replay rows 2026-10-10 17:15-17:30 UTC. Not independent.
with s as (
  select event_ts,symbol,score,confidence,evidence
  from veto.admission_replay_snapshots
  where model_version='admission-v0.3-empirical-edge'
  and event_ts>='2026-10-10T17:15:00Z' and event_ts<'2026-10-10T17:30:00Z'
  order by event_ts desc limit 1000
), factors as (
  select *,
    0.34*(evidence->'factors'->>'microstructure')::numeric
    +0.18*(evidence->'factors'->>'crowding')::numeric
    +0.22*(evidence->'factors'->>'macro')::numeric
    +0.12*(evidence->'factors'->>'positioning')::numeric as directional
  from s
), computed as (
  select *,50+0.9*directional
    -(evidence->'factors'->>'liquidity_penalty')::numeric
    -(evidence->'factors'->>'event_penalty')::numeric
    -0.35*(evidence->'factors'->>'portfolio_penalty')::numeric as raw_score
  from factors
)
select count(*)::int rows,
 count(distinct (event_ts,symbol))::int unique_symbol_times,
 count(distinct symbol)::int symbols,
 count(*) filter(where evidence->>'candidate_direction'='long')::int long_rows,
 count(*) filter(where evidence->>'candidate_direction'='short')::int short_rows,
 round(avg(abs(directional)),3) mean_abs_directional,
 round(avg((evidence->'factors'->>'liquidity_penalty')::numeric),3) mean_liquidity_penalty,
 round(avg(raw_score),3) mean_raw_score,
 round(max(raw_score),3) max_raw_score,
 round(avg(score),3) mean_observed_score,
 round(max(score),3) max_observed_score,
 round(avg(confidence),3) mean_confidence,
 count(*) filter(where score>=64)::int above_default_64
from computed;