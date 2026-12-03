-- AF-P002 generic matured-future-outcome collector, source-only.
-- Intended for DB-native pg_cron; independent of disabled GitHub Actions.
-- One candidate P002 slot per invocation, smallest eligible slot index.
-- Append ONLY into the private hash-linked research memory. Never orders.
with refs as materialized (
 select m.observed_at,m.row_sha256,m.payload,
        (m.payload->>'slot_index')::int slot_index
 from veto.alpha_factory_research_memory m
 where m.stream_id='alpha-factory.prospective-p002'
   and m.event_kind='FORWARD_REFERENCE'
   and m.observed_at >= statement_timestamp()-interval '35 days'
   and not exists (
      select 1 from veto.alpha_factory_research_memory o
      where o.stream_id='alpha-factory.prospective-p002'
        and o.idempotency_key='AF-P002-OUTCOME-'||
              lpad((m.payload->>'slot_index'),6,'0')
   )
), locked as (
 select r.observed_at,r.row_sha256,r.slot_index,r.payload,
        x,
        (x->>'replay_id')::bigint replay_id,
        x->>'symbol' symbol,
        (x->>'event_ts')::timestamptz event_ts,
        (x->>'created_at')::timestamptz created_at,
        x->>'candidate_direction' direction,
        x->>'observed_decision' decision,
        (x->>'score')::numeric score,
        (x->>'confidence')::numeric confidence,
        (x->>'estimated_cost_bps')::numeric assumed_cost,
        (x->>'forecast_available')::boolean available,
        (x->>'forecast_directional_bps')::numeric forecast_bps,
        (x->>'required_edge_bps')::numeric required_bps,
        x->>'methodology' method,
        x->>'training_version' training_version
 from refs r cross join lateral jsonb_array_elements(r.payload->'frozen') x
 where r.payload->>'protocol'='alpha-factory-prospective-p002-v1'
   and r.payload->>'execution_authority'='NONE'
   and r.payload->>'all_source_outcomes_unresolved_at_capture'='true'
), matched as (
 select l.*,r.forward_return_bps,r.resolved_at,
 coalesce(
  r.id=l.replay_id
  and r.model_version='admission-v0.3-empirical-edge'
  and r.symbol=l.symbol and r.event_ts=l.event_ts
  and r.created_at=l.created_at
  and r.decision=l.decision
  and r.score=l.score and r.confidence=l.confidence
  and r.estimated_cost_bps=l.assumed_cost
  and r.evidence->>'candidate_direction'=l.direction
  and (r.evidence->'edge_forecast'->>'available')::boolean=l.available
  and (r.evidence->'edge_forecast'->>'directional_edge_bps')::numeric
    is not distinct from l.forecast_bps
  and (r.evidence->>'required_edge_bps')::numeric
    is not distinct from l.required_bps
  and r.evidence->'edge_forecast'->>'methodology_version'=l.method
  and r.evidence->'edge_forecast'->>'training_model_version'=l.training_version
  and l.x->>'forward_label_at_capture'='UNRESOLVED'
 ,false) source_match,
 coalesce(r.forward_return_bps is not null
       and r.resolved_at>l.observed_at
       and r.resolved_at<=statement_timestamp(),false) forward_resolved
 from locked l left join veto.admission_replay_snapshots r on r.id=l.replay_id
), pairs as (
 select slot_index,min(observed_at) captured_at,min(row_sha256) source_sha,
        min(payload->>'manifest_sha256') manifest_sha,
        min(payload->>'deterministic_symbol') asset,
        min(payload->>'slot_start_utc') slot_text,
        count(*)::int candidates,
        count(distinct (symbol,event_ts))::int event_times,
        count(*) filter(where direction='long')::int long_rows,
        count(*) filter(where direction='short')::int short_rows,
        count(*) filter(where source_match)::int matched_rows,
        count(*) filter(where forward_resolved)::int future_labeled_rows,
        bool_and(available) both_forecasts,
        max(forecast_bps) filter(where direction='long') forecast_long,
        max(forecast_bps) filter(where direction='short') forecast_short,
        max(forward_return_bps) filter(where direction='long') market_long,
        max(forward_return_bps) filter(where direction='short') market_short,
        max(assumed_cost) filter(where direction='long') cost_long,
        max(assumed_cost) filter(where direction='short') cost_short,
        min(event_ts) event_start,max(event_ts) event_end,
        min(created_at) oldest_created,max(created_at) latest_created
 from matched group by slot_index
), eligible as (
 select *,
 case when both_forecasts and forecast_long>forecast_short then 'LONG'
      when both_forecasts and forecast_short>forecast_long then 'SHORT'
      else 'ABSTAIN' end picked
 from pairs
 where candidates=2 and event_times=1
   and long_rows=1 and short_rows=1
   and matched_rows=2 and future_labeled_rows=2
   and abs(market_long-market_short)<0.0001
   and captured_at<=statement_timestamp()-interval '600 seconds'
   and source_sha ~ '^[0-9a-f]{64}$'
   and manifest_sha ~ '^[0-9a-f]{64}$'
   and slot_index>=0
   and asset=(array['BTC','ETH','SOL','BNB','XRP','DOGE',
                     'AVAX','LINK','AAVE','SUI'])[1+(slot_index%10)]
   and slot_text::timestamptz=
     '2026-10-10T18:00:00Z'::timestamptz+slot_index*interval '6 hours'
   and captured_at >= slot_text::timestamptz
   and captured_at < slot_text::timestamptz + interval '1 hour'
   and event_start >= captured_at-interval '90 seconds'
   and event_end < captured_at
   and oldest_created >= captured_at-interval '90 seconds'
   and latest_created <= captured_at
), choose_one as (
 select * from eligible order by slot_index asc limit 1
)
insert into veto.alpha_factory_research_memory
(stream_id,sequence_number,idempotency_key,event_kind,hypothesis_id,
 dataset_sha256,payload,prev_sha256,row_sha256)
select 'alpha-factory.prospective-p002',1,
 'AF-P002-OUTCOME-'||lpad(slot_index::text,6,'0'),
 'FORWARD_OUTCOME','AF-P002-SIX-HOUR-DISTINCT-EPISODES',null,
 jsonb_build_object(
  'protocol','alpha-factory-prospective-p002-v1',
  'slot_index',slot_index,'slot',slot_text,'asset',asset,
  'source_receipt_sha256',source_sha,
  'source_manifest_sha256',manifest_sha,
  'source_rows',candidates,'unique_market_events',event_times,
  'matched_unchanged_rows',matched_rows,
  'future_labels_resolved_strictly_after_capture',future_labeled_rows,
  'minimum_maturity_seconds',600,
  'chosen_by_frozen_forecast',picked,
  'modelled_selected_after_assumed_cost_bps',
  case when picked='LONG' then round(market_long-cost_long,5)
       when picked='SHORT' then round(-market_short-cost_short,5)
       else null end,
  'fixed_long_after_assumed_cost_bps',round(market_long-cost_long,5),
  'fixed_short_after_assumed_cost_bps',round(-market_short-cost_short,5),
  'source_immutable',true,
  'point_in_time_training_attested',false,
  'execution_authority','NONE',
  'actual_trading_fills',0,'alpha_statistically_validated',false,
  'science_status','ONE_PROSPECTIVE_SLOT_NO_INDEPENDENT_VALIDATION'),
 repeat('0',64),repeat('0',64)
from choose_one
on conflict(stream_id,idempotency_key) do nothing
returning event_id,observed_at,stream_id,row_sha256;