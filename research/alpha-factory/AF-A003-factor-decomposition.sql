-- Caution: broad factor-decomposition query was attempted but timed out in connected Supabase.
-- It has NOT produced verified results. Use the bounded, verified 1000-row
-- AF-A003-directional-pair-check.sql instead until this is optimized.
-- AF-A003 additional descriptive decomposition: same preregistered fixed,
-- capped, already-historical slice. No hypothetical policy overrides.
with chosen as materialized (
 select id,event_ts,created_at,decision,score,confidence,evidence
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
   and event_ts >= '2026-10-10T15:30:00Z'::timestamptz and event_ts < '2026-10-10T17:30:00Z'::timestamptz
   and created_at >= '2026-10-10T15:30:00Z'::timestamptz and created_at < '2026-10-10T17:30:00Z'::timestamptz
 order by event_ts desc,id desc limit 12000
), factors as (
 select score,confidence,
   (evidence->'factors'->>'microstructure')::numeric as micro,
   (evidence->'factors'->>'crowding')::numeric as crowding,
   (evidence->'factors'->>'macro')::numeric as macro,
   (evidence->'factors'->>'positioning')::numeric as positioning,
   (evidence->'factors'->>'liquidity_penalty')::numeric as liquidity_penalty,
   (evidence->'factors'->>'event_penalty')::numeric as event_penalty,
   (evidence->'factors'->>'portfolio_penalty')::numeric as portfolio_penalty,
   (evidence->>'coverage')::numeric as coverage,
   evidence->'review_reasons' ? 'FORECAST_EDGE_UNOBSERVED' as forecast_missing,
   evidence->'review_reasons' ? 'EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE' as below_hurdle
 from chosen
), decomposition as (
 select *, 
  50 + 0.90*(0.34*micro+0.18*crowding+0.22*macro+0.12*positioning)
   -liquidity_penalty-event_penalty-0.35*portfolio_penalty as raw_before_confidence
 from factors
)
select
 count(*)::int rows,
 round(avg(score),3) mean_score,
 round(avg(confidence),4) mean_confidence,
 round(avg(raw_before_confidence),3) mean_raw_before_confidence,
 round(avg(micro),3) mean_microstructure,
 round(avg(crowding),3) mean_crowding,
 round(avg(macro),3) mean_macro,
 round(avg(positioning),3) mean_positioning,
 round(avg(liquidity_penalty),3) mean_liquidity_penalty,
 round(avg(event_penalty),3) mean_event_penalty,
 round(avg(portfolio_penalty),3) mean_portfolio_penalty,
 round(avg(coverage),3) mean_coverage,
 count(*) filter (where raw_before_confidence < 50)::int raw_below_neutral,
 count(*) filter (where raw_before_confidence >= 64)::int raw_at_least_default_64,
 count(*) filter (where raw_before_confidence > 50)::int raw_positive,
 count(*) filter (where micro < 0)::int negative_micro,
 count(*) filter (where macro < 0)::int negative_macro,
 count(*) filter (where forecast_missing)::int forecast_missing_n,
 count(*) filter (where below_hurdle)::int below_hurdle_n,
 round(avg(score) filter(where forecast_missing),2) mean_score_missing_edge,
 round(avg(score) filter(where below_hurdle),2) mean_score_low_edge,
 round(avg(confidence) filter(where forecast_missing),3) confidence_missing_edge,
 round(avg(confidence) filter(where below_hurdle),3) confidence_low_edge,
 count(*) filter (where forecast_missing and below_hurdle)::int both_exclusive_reasons
from decomposition;