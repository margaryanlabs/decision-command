-- AF-P002 first UTC slot ONLY: read-only source reconciliation.
-- Source reference was locked at 2026-10-10 18:49:36 UTC while future
-- labels were NULL. Respect >=600s minimum label maturity. No backfill.
-- Exact pair IDs are read from private append-only memory, never chosen again.
with locked as (
 select m.observed_at,m.row_sha256,m.payload
 from veto.alpha_factory_research_memory m
 where m.stream_id='alpha-factory.prospective-p002'
 and m.idempotency_key='AF-P002-SLOT-20261010T18'
), frozen as (
 select locked.observed_at, locked.row_sha256,
 locked.payload->>'manifest_sha256' manifest_hash,
 locked.payload->>'deterministic_symbol' asset,
 locked.payload->>'slot_start_utc' slot,
 (x->>'replay_id')::bigint id,
 (x->>'symbol') symbol,(x->>'event_ts')::timestamptz event_ts,
 (x->>'created_at')::timestamptz created_at,
 x->>'candidate_direction' side,x->>'observed_decision' decision,
 (x->>'score')::numeric score,
 (x->>'confidence')::numeric confidence,
 (x->>'estimated_cost_bps')::numeric assumed_cost,
 (x->>'forecast_available')::boolean available,
 (x->>'forecast_directional_bps')::numeric predicted_gross_bps,
 (x->>'required_edge_bps')::numeric required_edge,
 x->>'methodology' methodology,
 x->>'training_version' training_version,
 x->>'forward_label_at_capture' label_state
 from locked cross join lateral jsonb_array_elements(locked.payload->'frozen') x
), checked as (
 select f.*,
 r.forward_return_bps::numeric realized_market_bps,r.resolved_at,
 coalesce((
   r.id=f.id and r.model_version='admission-v0.3-empirical-edge'
   and r.symbol=f.symbol and r.event_ts=f.event_ts and r.created_at=f.created_at
   and r.decision=f.decision and r.score=f.score
   and r.confidence=f.confidence and r.estimated_cost_bps=f.assumed_cost
   and r.evidence->>'candidate_direction'=f.side
   and (r.evidence->'edge_forecast'->>'available')::boolean=f.available
   and (r.evidence->'edge_forecast'->>'directional_edge_bps')::numeric is not distinct from f.predicted_gross_bps
   and (r.evidence->>'required_edge_bps')::numeric is not distinct from f.required_edge
   and r.evidence->'edge_forecast'->>'methodology_version'=f.methodology
   and r.evidence->'edge_forecast'->>'training_model_version'=f.training_version
   and f.label_state='UNRESOLVED'
 ),false) source_unchanged,
 coalesce(r.resolved_at>f.observed_at and r.forward_return_bps is not null,false) has_future_label
 from frozen f left join veto.admission_replay_snapshots r on r.id=f.id
), one_pair as(
 select
 count(*)::int source_rows,
 count(distinct (symbol,event_ts))::int events,
 count(*) filter(where side='long')::int long_rows,
 count(*) filter(where side='short')::int short_rows,
 count(*) filter(where source_unchanged)::int exact_source_matches,
 count(*) filter(where has_future_label)::int future_labeled_rows,
 min(observed_at) capture_time,
 min(row_sha256) source_receipt_hash,
 min(manifest_hash) manifest_hash,
 min(asset) target_asset,
 min(slot) utc_slot,
 max(predicted_gross_bps) filter(where side='long') forecast_long,
 max(predicted_gross_bps) filter(where side='short') forecast_short,
 bool_and(available) both_forecasts_available,
 max(realized_market_bps) filter(where side='long') market_long,
 max(realized_market_bps) filter(where side='short') market_short,
 max(assumed_cost) filter(where side='long') cost_long,
 max(assumed_cost) filter(where side='short') cost_short
 from checked
), assessment as (
 select *,
 (source_rows=2 and events=1 and long_rows=1 and short_rows=1
 and exact_source_matches=2 and future_labeled_rows=2
 and capture_time + interval '600 seconds' <= statement_timestamp()
 and abs(market_long-market_short)<=0.0001
 and target_asset='BTC'
 and utc_slot='2026-10-10T18:00:00+00:00') as ready,
 case when both_forecasts_available and forecast_long>forecast_short then 'LONG'
 when both_forecasts_available and forecast_short>forecast_long then 'SHORT'
 else 'ABSTAIN' end chosen
 from one_pair
)
select jsonb_build_object(
 'protocol','alpha-factory-prospective-p002-v1',
 'slot','2026-10-10T18:00:00Z',
 'private_source_reference',source_receipt_hash,
 'source_manifest_sha',manifest_hash,
 'source_rows',source_rows,'unique_market_events',events,
 'original_source_rows_unchanged',exact_source_matches,
 'future_labels_resolved_strictly_after_capture',future_labeled_rows,
 'at_least_600_seconds_after_capture',
 coalesce(capture_time + interval '600 seconds'<=statement_timestamp(),false),
 'ready_to_commit_result',coalesce(ready,false),
 'chosen_by_frozen_forecast',case when ready then chosen else null end,
 'modelled_selected_after_assumed_cost_bps',
 case when ready then case when chosen='LONG' then round(market_long-cost_long,5)
 when chosen='SHORT' then round(-market_short-cost_short,5) else null end else null end,
 'fixed_long_after_assumed_cost_bps',
 case when ready then round(market_long-cost_long,5) else null end,
 'fixed_short_after_assumed_cost_bps',
 case when ready then round(-market_short-cost_short,5) else null end,
 'forecast_training_point_in_time_independently_attested',false,
 'actual_broker_fills',0,
 'alpha_statistically_validated',false,
 'science_status','ONE_SLOT_NO_INDEPENDENT_VALIDATION'
) as observed_reconciliation
from assessment;