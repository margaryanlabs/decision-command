-- AF-P001: evaluate locked source IDs only after their future labels mature.
-- This is a READ-ONLY research query. No strategy parameters are tuned.
-- Never joins a new selection cohort or changes source/risk/trade state.
with reference as (
 select observed_at,payload
 from veto.alpha_factory_research_memory
 where stream_id='alpha-factory.prospective-p001'
 and idempotency_key='AF-P001-LOCK-20261010'
), fixed as (
 select ref.observed_at,
   item->>'symbol' as symbol,
   (item->>'event_ts')::timestamptz event_ts,
   (item->>'replay_id')::bigint replay_id,
   item->>'candidate_direction' direction,
   (item->>'forecast_available')::boolean forecast_available,
   (item->>'forecast_directional_bps')::numeric predicted_directional_bps,
   (item->>'estimated_cost_bps')::numeric frozen_assumed_cost_bps,
   item
 from reference ref cross join lateral
 jsonb_array_elements(ref.payload->'private_frozen_candidates') item
), inspected as (
 select f.*,
   r.forward_return_bps::numeric actual_market_return_bps,
   r.resolved_at,
   (r.id is not null
    and r.symbol=f.symbol and r.event_ts=f.event_ts
    and r.evidence->>'candidate_direction'=f.direction
    and r.created_at=(f.item->>'created_at')::timestamptz
    and r.score=(f.item->>'score')::numeric
    and r.evidence->'edge_forecast'->'available' = f.item->'forecast_available'
    and r.evidence->'edge_forecast'->'directional_edge_bps'
       = f.item->'forecast_directional_bps') as source_unchanged
 from fixed f left join veto.admission_replay_snapshots r on r.id=f.replay_id
), inventory as (
 select count(*)::int rows,
 count(distinct (symbol,event_ts))::int distinct_events,
 count(*) filter(where source_unchanged)::int matched_unchanged,
 count(*) filter(where actual_market_return_bps is not null and resolved_at>observed_at)::int forward_labeled,
 min(observed_at) as capture_timestamp
 from inspected
), paired as (
 select symbol,event_ts,count(*)::int candidates,
  bool_and(source_unchanged) valid_sources,
  bool_and(resolved_at>observed_at and actual_market_return_bps is not null) labels_matured,
  bool_and(forecast_available) both_forecasts_available,
  max(predicted_directional_bps) filter(where direction='long') long_predicted_bps,
  max(predicted_directional_bps) filter(where direction='short') short_predicted_bps,
  max(actual_market_return_bps) filter(where direction='long') market_bps,
  max(frozen_assumed_cost_bps) filter(where direction='long') long_cost,
  max(frozen_assumed_cost_bps) filter(where direction='short') short_cost
 from inspected group by symbol,event_ts
), outcomes as (
 select *,
  case when both_forecasts_available and labels_matured and valid_sources
        and long_predicted_bps>short_predicted_bps then market_bps-long_cost
       when both_forecasts_available and labels_matured and valid_sources
        and short_predicted_bps>long_predicted_bps then -market_bps-short_cost
       else null end as predicted_choice_after_cost,
  case when labels_matured and valid_sources then market_bps-long_cost end all_long_after_cost,
  case when labels_matured and valid_sources then -market_bps-short_cost end all_short_after_cost
 from paired
)
select jsonb_build_object(
 'protocol','alpha-factory-prospective-p001-v1',
 'research_source','LOCKED_EXACT_REPLAY_IDS',
 'sample_candidate_rows',i.rows,
 'sample_unique_events',i.distinct_events,
 'matched_unchanged_rows',i.matched_unchanged,
 'future_labeled_after_capture_rows',i.forward_labeled,
 'reference_captured_at',i.capture_timestamp,
 'minimum_maturity_seconds',300,
 'sufficient_maturity',now()>=i.capture_timestamp+interval '300 seconds',
 'ready_for_scientific_readout',coalesce(
   i.rows=8 and i.distinct_events=4 and i.matched_unchanged=8
   and i.forward_labeled=8 and now()>=i.capture_timestamp+interval '300 seconds',
   false),
 'all_pairs',(select count(*)::int from outcomes),
 'paired_with_both_available_forecasts',
 (select count(*)::int from outcomes where both_forecasts_available and labels_matured and valid_sources),
 'modelled_metrics_if_mature',
 case when i.rows=8 and i.distinct_events=4 and i.matched_unchanged=8
   and i.forward_labeled=8 and now()>=i.capture_timestamp+interval '300 seconds'
 then (select jsonb_build_object(
  'model_selected_mean_after_assumed_cost_bps',round(avg(predicted_choice_after_cost),5),
  'always_long_mean_after_assumed_cost_bps',round(avg(all_long_after_cost),5),
  'always_short_mean_after_assumed_cost_bps',round(avg(all_short_after_cost),5),
  'valid_selected_events',count(predicted_choice_after_cost),
  'positive_selected_events',count(*) filter(where predicted_choice_after_cost>0)
 ) from outcomes)
 else null end,
 'point_in_time_training_cache_attested',false,
 'risk_trade_authority','NONE',
 'science_state','TINY_PILOT_NOT_INDEPENDENT_NO_SIGNIFICANCE_TEST'
) as prospective_evaluation
from inventory i;