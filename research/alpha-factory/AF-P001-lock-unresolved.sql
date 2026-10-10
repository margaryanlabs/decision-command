-- AF-P001: first genuinely pre-label, point-in-time RESEARCH reference
-- Actual fixed receipt inserted 2026-10-10T18:15:59Z, event #20.
-- ONE-SHOT, not a migration, not a backfill: 4 most recent paired
-- symbol/events from last 90 seconds still awaiting outcome labels.
-- No trade, promotion, policy change or exchange connection.
-- The private RLS-protected research ledger contains the exact reference.
with pairs as materialized (
 select symbol,event_ts
 from veto.admission_replay_snapshots
 where model_version='admission-v0.3-empirical-edge'
 and event_ts >= statement_timestamp()-interval '90 seconds'
 and event_ts < statement_timestamp()
 and created_at >= statement_timestamp()-interval '90 seconds'
 and created_at < statement_timestamp()
 and forward_return_bps is null and resolved_at is null
 group by symbol,event_ts
 having count(*)=2
 and count(*) filter(where evidence->>'candidate_direction'='long')=1
 and count(*) filter(where evidence->>'candidate_direction'='short')=1
 order by event_ts desc,symbol limit 4
), frozen as materialized (
 select r.id,r.symbol,r.event_ts,r.created_at,r.decision,r.score,
 r.confidence,r.estimated_cost_bps,
 r.evidence->>'candidate_direction' candidate_direction,
 r.evidence->'edge_forecast'->'available' available,
 r.evidence->'edge_forecast'->'directional_edge_bps' forecast_directional_bps,
 r.evidence->'edge_forecast'->>'methodology_version' method,
 r.evidence->'edge_forecast'->>'training_model_version' training_version,
 r.evidence->>'required_edge_bps' required_edge_bps
 from veto.admission_replay_snapshots r
 join pairs p on p.symbol=r.symbol and p.event_ts=r.event_ts
 where r.model_version='admission-v0.3-empirical-edge'
 and r.forward_return_bps is null and r.resolved_at is null
), manifest as (
 select count(*)::int n,
 count(distinct(symbol,event_ts))::int n_events,
 jsonb_agg(jsonb_build_object(
 'replay_id',id,'symbol',symbol,'event_ts',event_ts,
 'created_at',created_at,'candidate_direction',candidate_direction,
 'observed_decision',decision,'score',score,'confidence',confidence,
 'estimated_cost_bps',estimated_cost_bps,
 'forecast_available',available,
 'forecast_directional_bps',forecast_directional_bps,
 'required_edge_bps',required_edge_bps,
 'methodology',method,'training_version',training_version,
 'future_label_at_capture','UNRESOLVED') order by event_ts desc,id desc) items
 from frozen
)
insert into veto.alpha_factory_research_memory(
 stream_id,sequence_number,idempotency_key,event_kind,hypothesis_id,
 dataset_sha256,payload,prev_sha256,row_sha256
)
select 'alpha-factory.prospective-p001',1,'AF-P001-LOCK-20261010',
 'DATASET_OBSERVED','AF-P001-FIRST-FUTURE-LABEL',null,
 jsonb_build_object('protocol','alpha-factory-prospective-p001-v1',
 'captured_at',statement_timestamp(),'source_window_seconds',90,
 'sample_size',m.n,'paired_events',m.n_events,
 'prospective_at_capture',true,
 'training_manifest_independently_attested',false,
 'private_frozen_candidates',m.items,
 'candidate_manifest_sha256',
 encode(extensions.digest(convert_to(m.items::text,'UTF8'),'sha256'),'hex'),
 'research_only',true,'trading_permission','NONE'),
 repeat('0',64),repeat('0',64)
from manifest m where m.n=8 and m.n_events=4
on conflict(stream_id,idempotency_key) do nothing
returning event_id,sequence_number,row_sha256,observed_at;