-- AF-A005 immutable, bounded, read-only training fact lineage sample.
-- Preregistered before this execution in veto.alpha_factory_research_memory
-- on 2026-10-10 19:50:04 UTC; later model-cache provenance NOT attested.
with source_rows as materialized(
  select replay_id,symbol,event_ts,regime,direction,gross_bps,
         source_resolved_at,materialized_at,strength_bucket
  from veto.admission_edge_training_facts
  where model_version='admission-v0.3-empirical-edge'
  order by event_ts desc,replay_id desc
  limit 4001
), sample as materialized(
  select * from source_rows order by event_ts desc,replay_id desc limit 4000
), market_events as materialized (
 select symbol,event_ts,count(*)::int candidate_rows,
    count(*) filter(where direction='long')::int long_rows,
    count(*) filter(where direction='short')::int short_rows,
    round(sum(gross_bps),6) as paired_gross_sum
 from sample group by symbol,event_ts
), summary as (
 select count(*)::int fact_rows,
 count(distinct (symbol,event_ts))::int unique_symbol_times,
 count(distinct symbol)::int symbols,
 count(distinct date_bin('5 minutes'::interval,event_ts,'2026-10-10T00:00:00Z'::timestamptz))::int distinct_five_min_market_times,
 count(distinct (symbol,date_bin('5 minutes'::interval,event_ts,'2026-10-10T00:00:00Z'::timestamptz)))::int distinct_symbol_five_min_clusters,
 count(*) filter(where direction='long')::int long_training_facts,
 count(*) filter(where direction='short')::int short_training_facts,
 count(*) filter(where source_resolved_at is null)::int missing_resolution_timestamp,
 count(*) filter(where materialized_at is null)::int missing_materialization_timestamp,
 count(*) filter(where source_resolved_at<event_ts)::int impossible_premature_resolution,
 count(*) filter(where materialized_at<source_resolved_at)::int materialized_before_outcome_resolution,
 count(*) filter(where materialized_at<event_ts)::int materialized_before_source_event,
 round(avg(extract(epoch from source_resolved_at-event_ts))::numeric,1) as avg_resolve_delay_sec,
 round((percentile_cont(.5) within group(order by extract(epoch from source_resolved_at-event_ts)))::numeric,1) median_resolve_delay_sec,
 round((percentile_cont(.95) within group(order by extract(epoch from source_resolved_at-event_ts)))::numeric,1) p95_resolve_delay_sec,
 round((percentile_cont(.5) within group(order by extract(epoch from materialized_at-source_resolved_at)))::numeric,1) median_materialization_after_label_sec,
 min(event_ts) first_event,max(event_ts) latest_event
 from sample
), pairing as (
 select count(*)::int sampled_market_events,
 count(*) filter(where candidate_rows=2 and long_rows=1 and short_rows=1)::int both_direction_complete,
 count(*) filter(where candidate_rows=1)::int single_direction_censored_by_sample,
 count(*) filter(where candidate_rows>2)::int duplicate_direction_market_events,
 count(*) filter(where candidate_rows=2 and long_rows=1 and short_rows=1 and abs(paired_gross_sum)<0.0001)::int paired_gross_exactly_cancel,
 count(*) filter(where candidate_rows=2 and long_rows=1 and short_rows=1 and abs(paired_gross_sum)>=0.0001)::int paired_gross_not_cancel
 from market_events
)
select jsonb_build_object(
 'protocol','alpha-factory-a005-training-provenance-v1',
 'source','veto.admission_edge_training_facts',
 'latest_sample_limit',4000,
 'sample_truncated',(select count(*)>4000 from source_rows),
 'descriptive_row_checks',(select to_jsonb(s) from summary s),
 'paired_direction_checks',(select to_jsonb(p) from pairing p),
 'scientific_boundary','No per-forecast cache digest or exact historical input manifest was independently attested; temporal materialization audit is only necessary, not sufficient, for ruling out lookahead.'
) finding;