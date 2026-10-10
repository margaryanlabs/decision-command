-- AF-A003: exploratory root-mechanism test; hypothesis recorded in
-- veto.alpha_factory_research_memory at 2026-10-10 17:44:44 UTC.
-- Data window ALREADY PAST; this is not forward observation or blind replication.
-- Scores use CURRENT repository admission.py arithmetic on rounded stored factors.
-- No policy changes, orders, user-level evidence or dynamic SQL.
with observed as materialized (
 select id,event_ts,created_at,decision,score,confidence,evidence
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
   and event_ts >= '2026-10-10T15:30:00Z'::timestamptz
   and event_ts < '2026-10-10T17:30:00Z'::timestamptz
   and created_at >= '2026-10-10T15:30:00Z'::timestamptz
   and created_at < '2026-10-10T17:30:00Z'::timestamptz
 order by event_ts desc,id desc
 limit 12001
), sample as materialized (
 select * from observed order by event_ts desc,id desc limit 12000
), reconstructed as (
 select s.*,
  case when jsonb_typeof(evidence->'factors')='object'
       and (evidence->'factors') ?& array[
         'microstructure','crowding','macro','positioning',
         'liquidity_penalty','event_penalty','portfolio_penalty'
       ]
  then least(100.0,greatest(0.0,
   50.0 +
   (0.90*(0.34*(evidence->'factors'->>'microstructure')::numeric+
          0.18*(evidence->'factors'->>'crowding')::numeric+
          0.22*(evidence->'factors'->>'macro')::numeric+
          0.12*(evidence->'factors'->>'positioning')::numeric)-
    (evidence->'factors'->>'liquidity_penalty')::numeric -
    (evidence->'factors'->>'event_penalty')::numeric -
    0.35*(evidence->'factors'->>'portfolio_penalty')::numeric
   )*confidence))
  else null end as reconstructed_score
 from sample s
), summary as (
 select
 count(*)::int n,
 count(*) filter(where decision='WAIT')::int wait_n,
 count(*) filter(where decision='VETO')::int veto_n,
 count(*) filter(where decision in ('ENTER_LONG','ENTER_SHORT'))::int enter_n,
 count(*) filter(where score<64)::int score_below_64_n,
 count(*) filter(where reconstructed_score is not null)::int reconstructable_n,
 count(*) filter(where reconstructed_score is not null and abs(reconstructed_score-score)<=0.15)::int score_matches_n,
 round(avg(abs(reconstructed_score-score)),4) as mean_abs_reconstruction_error,
 round(max(abs(reconstructed_score-score)),4) as max_abs_reconstruction_error,
 round(avg(score),3) as mean_score,
 round(max(score),3) as max_score,
 round((percentile_cont(0.50) within group(order by score))::numeric,3) as median_score,
 round((percentile_cont(0.95) within group(order by score))::numeric,3) as score_p95,
 round(avg(confidence),4) as mean_confidence,
 round((percentile_cont(0.50) within group(order by confidence))::numeric,4) as median_confidence,
 count(*) filter(where evidence->'review_reasons' ? 'FORECAST_EDGE_UNOBSERVED')::int forecast_missing_n,
 count(*) filter(where evidence->'review_reasons' ? 'EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE')::int below_hurdle_n,
 count(*) filter(where evidence->'review_reasons' ? 'INCOMPLETE_INDEPENDENT_EVIDENCE')::int evidence_missing_n,
 count(*) filter(where evidence->'review_reasons' ? 'DEGRADED_MARKET_DATA')::int degraded_n,
 min(event_ts) as sampled_earliest_at,max(event_ts) as sampled_latest_at
 from reconstructed
), histogram as (
 select least(9,greatest(0,floor(score/10)::int)) as bucket,
 count(*)::int n
 from reconstructed
 group by 1
)
select jsonb_build_object(
  'protocol','alpha-factory-empirical-a003-v1',
  'source','veto.admission_replay_snapshots',
  'sample_limit',12000,
  'truncated',(select count(*)>12000 from observed),
  'summary',(select to_jsonb(s) from summary s),
  'histogram',(select coalesce(jsonb_agg(jsonb_build_object(
    'range_start',bucket*10,'range_end',bucket*10+10,'n',n) order by bucket),'[]'::jsonb) from histogram)
) as observation;