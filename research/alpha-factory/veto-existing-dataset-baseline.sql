-- OPERATOR ONE-SHOT BASELINE: VETO's *existing* research inventory.
-- Executed by connected Supabase operator 2026-10-10. Not a migration:
-- DO NOT run it automatically during deployment or promote any strategy.
-- All aggregated sources are existing private tables, with no raw rows exposed.
-- Intentionally a single idempotent, dated baseline event.
with inventory as (
  select
    (select count(*) from veto.backtest_runs) as backtest_runs,
    (select count(*) from veto.backtest_runs where status='completed') as completed_backtests,
    (select max(created_at) from veto.backtest_runs) as last_backtest_at,
    (select count(*) from veto.backtest_runs where model_version='admission-v0.2') as admission_v02,
    (select count(*) from veto.backtest_runs where model_version='admission-v0.3-empirical-edge') as admission_v03,
    (select count(*) from veto.research_candidates) as candidates,
    (select count(*) from veto.research_candidates where status='RESEARCH_HOLD') as held,
    (select count(*) from veto.research_candidates where status='RESEARCH_ELIGIBLE') as research_eligible,
    (select count(*) from veto.experiment_registry) as experiments,
    (select count(*) from veto.research_snapshots) as research_snapshots,
    (select count(*) from veto.paper_execution_fills) as modeled_paper_fills,
    (select count(*) from veto.shadow_enrollments) as shadow_enrollments
)
insert into veto.alpha_factory_research_memory
  (stream_id,sequence_number,idempotency_key,event_kind,
   hypothesis_id,dataset_sha256,payload,prev_sha256,row_sha256)
select
 'alpha-factory.infrastructure', 1,
 'AF-VETO-EXISTING-RESEARCH-CATALOG-20261010',
 'DATASET_OBSERVED',
 'AF-VETO-EXISTING-EVIDENCE-CATALOG', null,
 jsonb_build_object(
    'protocol','veto-existing-research-catalog-one-shot-v1',
    'source','EXISTING_VETO_POSTGRES_AGGREGATES',
    'observed_at', pg_catalog.clock_timestamp(),
    'backtest_watermark', inv.last_backtest_at,
    'counts', jsonb_build_object(
      'backtest_runs',inv.backtest_runs,
      'completed_backtests',inv.completed_backtests,
      'admission_v02',inv.admission_v02,
      'admission_v03',inv.admission_v03,
      'research_candidates',inv.candidates,
      'held_candidates',inv.held,
      'research_eligible_candidates',inv.research_eligible,
      'experiment_registry_rows',inv.experiments,
      'research_snapshots',inv.research_snapshots,
      'modeled_paper_fills',inv.modeled_paper_fills,
      'shadow_enrollments',inv.shadow_enrollments
    ),
    'row_aggregation_only',true,
    'underlying_dataset_hash','NOT_VERIFIED',
    'independent_experiments_proven',false,
    'overlap_warning',
      'Backtest runs and repeated sliding windows are not independent discoveries or trades.',
    'scientific_status','INVENTORY_OBSERVATION_NOT_VALIDATED_ALPHA',
    'trading_authority','NONE',
    'paper_execution_attested',false
 ), repeat('0',64), repeat('0',64)
from inventory inv
on conflict (stream_id,idempotency_key) do nothing
returning event_id,stream_id,sequence_number,event_kind,row_sha256,observed_at;
