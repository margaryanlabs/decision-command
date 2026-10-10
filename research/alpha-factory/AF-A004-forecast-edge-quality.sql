-- A004 / preregistration 2026-10-10T18:02:46Z.
-- Fixed historical event+creation window 17:35:00–17:55:00 UTC.
-- Strictly read-only capped newest 12,000 rows; no user data emitted.
-- The registered net-edge-vs-required rule is more stringent than admission.py:
-- actual code compares GROSS signed forecast bps with required_edge_bps.
-- Report both to avoid accidentally treating net edge as an admission rule.
with candidates as materialized (
 select id,symbol,event_ts,created_at,decision,score,confidence,
        estimated_cost_bps,forward_return_bps,evidence
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
   and event_ts >= '2026-10-10T17:35:00Z'::timestamptz
   and event_ts < '2026-10-10T17:55:00Z'::timestamptz
   and created_at >= '2026-10-10T17:35:00Z'::timestamptz
   and created_at < '2026-10-10T17:55:00Z'::timestamptz
 order by event_ts desc,id desc
 limit 12001
), sampled as materialized (
 select * from candidates order by event_ts desc,id desc limit 12000
), measures as materialized (
 select *,
   lower(evidence->>'candidate_direction') as direction,
   (evidence->'edge_forecast'->>'available')::boolean as forecast_available,
   (evidence->'edge_forecast'->>'directional_edge_bps')::numeric as directional_forecast_bps,
   (evidence->>'required_edge_bps')::numeric as required_edge_bps,
   (evidence->>'net_edge_bps')::numeric as net_forecast_bps,
   (evidence->'edge_forecast'->>'sample_size')::integer as training_sample_n,
   evidence->'edge_forecast'->>'reason' as forecast_reason,
   evidence->'edge_forecast'->>'training_model_version' as training_model_version,
   case when lower(evidence->>'candidate_direction')='long' then forward_return_bps
        when lower(evidence->>'candidate_direction')='short' then -forward_return_bps
        else null end as realized_directional_gross_bps
 from sampled
), aggregate as (
 select count(*)::int as rows,
   count(distinct (symbol,event_ts))::int as distinct_symbol_events,
   count(distinct symbol)::int as distinct_symbols,
   count(*) filter (where direction='long')::int as proposed_long,
   count(*) filter (where direction='short')::int as proposed_short,
   count(*) filter (where decision='WAIT')::int as wait_count,
   count(*) filter (where decision='VETO')::int as veto_count,
   count(*) filter (where decision in('ENTER_LONG','ENTER_SHORT'))::int as enter_count,
   count(*) filter (where forecast_available is true)::int as forecast_available,
   count(*) filter (where forecast_available is false)::int as forecast_unavailable,
   count(*) filter (where forward_return_bps is not null)::int as resolved_outcomes,
   count(*) filter (where forecast_available and forward_return_bps is not null)::int as available_resolved,
   count(*) filter (where forecast_available and forward_return_bps is not null
                           and net_forecast_bps < required_edge_bps)::int as prereg_net_below_required,
   count(*) filter (where forecast_available and forward_return_bps is not null
                           and directional_forecast_bps < required_edge_bps)::int as actual_gross_below_required,
   count(*) filter (where forecast_available and forward_return_bps is not null
                           and directional_forecast_bps >= required_edge_bps)::int as actual_gross_above_required,
   count(*) filter (where forecast_available and forward_return_bps is not null
                           and realized_directional_gross_bps-estimated_cost_bps > 0)::int as positive_modelled_counterfactual,
   round(avg(directional_forecast_bps) filter(where forecast_available and forward_return_bps is not null),4)
       as mean_predicted_gross_directional_bps,
   round(avg(realized_directional_gross_bps) filter(where forecast_available and forward_return_bps is not null),4)
       as mean_realized_gross_directional_bps,
   round(avg(realized_directional_gross_bps-estimated_cost_bps)
       filter(where forecast_available and forward_return_bps is not null),4)
       as mean_modelled_counterfactual_net_bps,
   round(avg(estimated_cost_bps) filter(where forecast_available and forward_return_bps is not null),4)
       as mean_assumed_cost_bps,
   round(avg(training_sample_n) filter(where forecast_available and forward_return_bps is not null),2)
       as avg_training_bucket_n,
   round(avg(confidence),4) mean_confidence,
   round(avg(score),3) mean_score,
   min(event_ts) earliest_sampled_event,max(event_ts) latest_sampled_event
 from measures
), forecast_reasons as (
 select coalesce(forecast_reason,'NULL') as reason,count(*)::int as n
 from measures group by 1
), training_versions as (
 select coalesce(training_model_version,'NULL') as model,count(*)::int as n
 from measures group by 1
)
select jsonb_build_object(
 'protocol','alpha-factory-empirical-a004-v1',
 'truncated',(select count(*)>12000 from candidates),
 'sample_limit',12000,
 'aggregate',(select to_jsonb(a) from aggregate a),
 'forecast_reasons',(select jsonb_object_agg(reason,n) from forecast_reasons),
 'training_versions',(select jsonb_object_agg(model,n) from training_versions)
) as finding;