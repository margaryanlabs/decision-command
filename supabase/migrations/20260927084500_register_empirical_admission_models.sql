-- Register empirical admission model generations in both legacy proof
-- registry and current governance registry. This is additive metadata only.

insert into veto.legacy_model_versions(
  version,status,feature_schema_version,params,notes
) values
(
  'admission-v0.3-empirical-edge',
  'research',
  'feature-store-v1',
  jsonb_build_object(
    'role','public_market_admission',
    'edge_methodology','empirical-admission-edge-v1',
    'training_model_version','admission-v0.2',
    'execution_enabled',false,
    'portfolio_authority',false
  ),
  'Public market-level admission model. Empirical 5m edge is sample-gated; private portfolio/execution authority remains separate.'
),
(
  'admission-v0.4-cohort-shadow',
  'shadow',
  'feature-store-v1',
  jsonb_build_object(
    'role','prospective_challenger',
    'edge_methodology','empirical-admission-cohort-v1',
    'training_model_version','admission-v0.2',
    'cohort_dimensions',jsonb_build_array('symbol','regime','direction','crowding_bucket','positioning_bucket'),
    'execution_enabled',false,
    'promotion_authority',false
  ),
  'Research-only prospective cohort challenger. Never changes public decisions or execution authority without explicit validated promotion.'
)
on conflict(version) do update set
  status=excluded.status,
  feature_schema_version=excluded.feature_schema_version,
  params=excluded.params,
  notes=excluded.notes;

insert into veto.model_versions(
  engine,version,status,created_by,feature_versions,validation_results,
  limitations,source_code_reference,methodology
) values
(
  'trade_admission',
  'admission-v0.3-empirical-edge',
  'RESEARCH',
  'runtime-migration',
  jsonb_build_object('feature_store','feature-store-v1','edge','empirical-admission-edge-v1'),
  '{}'::jsonb,
  array[
    'No claim of validated alpha until proof gates pass.',
    'Public market decision only; private portfolio and execution remain separate fail-closed gates.'
  ]::text[],
  'services/veto_intelligence/veto_intelligence/admission_edge_forecast.py',
  jsonb_build_object(
    'horizon','5m',
    'minimum_sample',100,
    'forecast','min(median,95pct_lower_bound)',
    'lookback','24h'
  )
),
(
  'trade_admission',
  'admission-v0.4-cohort-shadow',
  'SHADOW',
  'runtime-migration',
  jsonb_build_object('feature_store','feature-store-v1','edge','empirical-admission-cohort-v1'),
  '{}'::jsonb,
  array[
    'Prospective shadow only.',
    'No execution authority.',
    'No automatic promotion authority.',
    'Requires prospective outcomes and multi-window validation before review.'
  ]::text[],
  'services/veto_intelligence/veto_intelligence/admission_edge_forecast.py',
  jsonb_build_object(
    'horizon','5m',
    'minimum_sample',100,
    'cohort_dimensions',jsonb_build_array('symbol','regime','direction','crowding_bucket','positioning_bucket'),
    'forecast','min(median,95pct_lower_bound)'
  )
)
on conflict(engine,version) do update set
  status=excluded.status,
  feature_versions=excluded.feature_versions,
  validation_results=excluded.validation_results,
  limitations=excluded.limitations,
  source_code_reference=excluded.source_code_reference,
  methodology=excluded.methodology;
