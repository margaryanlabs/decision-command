-- AF-P002 / registered BEFORE first selection, private hypothesis event #22.
-- Deterministic six-hour UTC slots, 10-symbol round robin. ONE paired market
-- event per slot and NO replacement if a capture is missing.
-- Important: this is a one-slot atomic INSERT, not a source trade mutation.
with clock as materialized (
 select statement_timestamp() captured_at,
        '2026-10-10T18:00:00Z'::timestamptz anchor
), plan as (
 select captured_at,
        anchor + floor(extract(epoch from captured_at-anchor)/21600)::int * interval '6 hours' slot_start,
        floor(extract(epoch from captured_at-anchor)/21600)::int slot_index
 from clock
), target as (
 select captured_at,slot_start,slot_index,
        (array['BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','AAVE','SUI'])
          [1+(slot_index%10)] asset
 from plan
 where slot_index >= 0 and captured_at >= slot_start
   and captured_at < slot_start + interval '1 hour'
), eligible as materialized (
 select r.id,r.symbol,r.event_ts,r.created_at,r.decision,r.score,r.confidence,
 r.estimated_cost_bps,r.evidence,
 t.captured_at,t.slot_start,t.slot_index,t.asset
 from target t
 join veto.admission_replay_snapshots r
   on r.model_version='admission-v0.3-empirical-edge' and r.symbol=t.asset
 where r.event_ts >= t.captured_at-interval '90 seconds'
   and r.event_ts < t.captured_at
   and r.created_at >= t.captured_at-interval '90 seconds'
   and r.created_at <= t.captured_at
   and r.forward_return_bps is null
   and r.resolved_at is null
), chosen_event as (
 select symbol,event_ts, max(slot_index)::int slot_index
 from eligible group by symbol,event_ts
 having count(*)=2
   and count(*) filter(where evidence->>'candidate_direction'='long')=1
   and count(*) filter(where evidence->>'candidate_direction'='short')=1
 order by event_ts desc limit 1
), paired as materialized (
 select e.*
 from eligible e join chosen_event c on c.symbol=e.symbol and c.event_ts=e.event_ts
), manifest as (
 select count(*)::int n,count(distinct(symbol,event_ts))::int unique_events,
 min(captured_at) captured_at,min(slot_start) slot_start,
 min(slot_index)::int slot_index,min(asset) deterministic_symbol,
 jsonb_agg(jsonb_build_object(
  'replay_id',id,'symbol',symbol,'event_ts',event_ts,'created_at',created_at,
  'candidate_direction',evidence->>'candidate_direction',
  'observed_decision',decision,'score',score,'confidence',confidence,
  'estimated_cost_bps',estimated_cost_bps,
  'forecast_available',evidence->'edge_forecast'->'available',
  'forecast_directional_bps',evidence->'edge_forecast'->'directional_edge_bps',
  'required_edge_bps',evidence->>'required_edge_bps',
  'methodology',evidence->'edge_forecast'->>'methodology_version',
  'training_version',evidence->'edge_forecast'->>'training_model_version',
  'forward_label_at_capture','UNRESOLVED')
  order by event_ts desc,id desc) frozen_items
 from paired
)
insert into veto.alpha_factory_research_memory
(stream_id,sequence_number,idempotency_key,event_kind,hypothesis_id,
 dataset_sha256,payload,prev_sha256,row_sha256)
select 'alpha-factory.prospective-p002',1,
 'AF-P002-SLOT-'||to_char(slot_start at time zone 'UTC','YYYYMMDD"T"HH24'),
 'FORWARD_REFERENCE','AF-P002-SIX-HOUR-DISTINCT-EPISODES',null,
 jsonb_build_object(
   'protocol','alpha-factory-prospective-p002-v1',
   'registered_protocol_sha256','469cb32c31737aee7de2cb639e781ad646c8dd29239af3c0c12aeab09415bc6d',
   'captured_at',captured_at,
   'slot_start_utc',slot_start,
   'slot_index',slot_index,
   'deterministic_symbol',deterministic_symbol,
   'sample_rows',n,'unique_symbol_times',unique_events,
   'training_attested',false,
   'all_source_outcomes_unresolved_at_capture',true,
   'frozen',frozen_items,
   'manifest_sha256',encode(extensions.digest(
        convert_to(frozen_items::text,'UTF8'),'sha256'),'hex'),
   'minimum_label_maturity_seconds',600,
   'execution_authority','NONE','paper_fills',0,
   'research_only',true),
 repeat('0',64),repeat('0',64)
from manifest where n=2 and unique_events=1
on conflict(stream_id,idempotency_key) do nothing
returning event_id,stream_id,sequence_number,row_sha256,observed_at,
payload->>'deterministic_symbol' symbol,
payload->>'slot_start_utc' slot;