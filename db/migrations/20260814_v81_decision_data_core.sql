-- V81: canonical Decision Data Core control plane.
--
-- High-frequency provider payloads stay in ClickHouse/object storage.  These
-- tables hold bounded metadata, governance, derived projections and durable job
-- state.  No table in this migration is a substitute for the raw data plane.

create schema if not exists veto;

create table if not exists veto.providers (
  provider_id text primary key,
  display_name text not null,
  layer text not null,
  integration_state text not null check (integration_state in (
    'LIVE', 'IMPLEMENTED', 'ADAPTER_READY', 'KEY_REQUIRED', 'CONTRACT_REQUIRED', 'DISABLED'
  )),
  capabilities text[] not null default '{}',
  transports text[] not null default '{}',
  asset_classes text[] not null default '{}',
  quality_tier text not null default 'public',
  adapter_name text,
  required_environment text[] not null default '{}',
  health_status text not null default 'UNOBSERVED' check (health_status in (
    'UNOBSERVED', 'HEALTHY', 'DEGRADED', 'DISCONNECTED', 'QUARANTINED'
  )),
  last_observed_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists veto.provider_licenses (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references veto.providers(provider_id) on delete cascade,
  license_version text not null,
  commercial_use text not null,
  storage_rights text not null,
  redistribution_rights text not null,
  attribution_requirements text not null,
  usage_rights text not null,
  terms_url text,
  verified_at timestamptz,
  verified_by text,
  effective_from timestamptz not null default now(),
  effective_until timestamptz,
  notes text,
  unique (provider_id, license_version)
);

insert into veto.providers(
  provider_id,display_name,layer,integration_state,capabilities,transports,
  asset_classes,quality_tier,adapter_name,required_environment,metadata
) values
  ('bybit','Bybit V5','cex_derivatives','LIVE',array['trades','order_book','liquidations','funding','open_interest'],array['websocket','rest'],array['crypto'],'public','PublicMarketCollector','{}',jsonb_build_object('runtime_truth','primary collector code; live health is separate')),
  ('binance','Binance USD-M','cex_derivatives','IMPLEMENTED',array['trades','order_book','liquidations','funding','open_interest','history'],array['websocket','rest'],array['crypto'],'public','BinanceStreamAdapter','{}',jsonb_build_object('activation','VETO_AUX_STREAM_VENUES')),
  ('okx','OKX V5','cex_derivatives','IMPLEMENTED',array['trades','order_book','funding','open_interest'],array['websocket','rest'],array['crypto'],'public','OkxStreamAdapter','{}',jsonb_build_object('activation','VETO_AUX_STREAM_VENUES')),
  ('coinbase','Coinbase Exchange','cex_spot','IMPLEMENTED',array['trades','level2','spot_context'],array['websocket','rest'],array['crypto'],'public','CoinbaseStreamAdapter','{}',jsonb_build_object('activation','VETO_AUX_STREAM_VENUES')),
  ('deribit','Deribit','options_derivatives','IMPLEMENTED',array['perpetual','options_chain','iv','greeks','open_interest'],array['websocket','rest'],array['crypto'],'public','DeribitOptionsAdapter','{}',jsonb_build_object('activation','VETO_AUX_STREAM_VENUES')),
  ('hyperliquid','Hyperliquid','perp_dex','IMPLEMENTED',array['trades','order_book','funding','open_interest'],array['websocket','rest'],array['crypto'],'public','HyperliquidStreamAdapter','{}',jsonb_build_object('activation','VETO_AUX_STREAM_VENUES')),
  ('defi_gateway','VETO DeFi Gateway','defi','ADAPTER_READY',array['dex','credit','stablecoins','bridges'],array['https'],array['crypto'],'gateway','DexGatewayAdapter',array['VETO_DEFI_GATEWAY_URL'],'{}'::jsonb),
  ('onchain_gateway','VETO On-chain Gateway','onchain','ADAPTER_READY',array['activities','entity_labels'],array['https'],array['crypto'],'gateway','OnchainGatewayAdapter',array['VETO_ONCHAIN_GATEWAY_URL'],'{}'::jsonb),
  ('fred','Federal Reserve Economic Data','macro','KEY_REQUIRED',array['rates','real_yields','financial_conditions'],array['rest'],array['macro','rate','fx','commodity'],'public','fetch_fred_context',array['VETO_FRED_API_KEY'],'{}'::jsonb),
  ('gold_gateway','Licensed Gold Context Gateway','gold','ADAPTER_READY',array['gc_curve','options','cot','etf_flows','physical_demand'],array['https'],array['commodity'],'gateway','GoldGatewayAdapter',array['VETO_GOLD_CONTEXT_URL'],'{}'::jsonb),
  ('licensed_market_data','Institutional Market Data Gateway','premium_market_data','CONTRACT_REQUIRED',array['ticks','full_depth','reference_data'],array['https'],array['crypto','equity','fx','rate','commodity'],'institutional','LicensedProviderAdapter','{}','{}'::jsonb),
  ('professional_news','Professional Event Gateway','premium_events','CONTRACT_REQUIRED',array['machine_readable_news','event_taxonomy'],array['https'],array['crypto','equity','fx','commodity','macro'],'institutional','LicensedProviderAdapter','{}','{}'::jsonb)
on conflict(provider_id) do update set
  display_name=excluded.display_name,
  layer=excluded.layer,
  integration_state=excluded.integration_state,
  capabilities=excluded.capabilities,
  transports=excluded.transports,
  asset_classes=excluded.asset_classes,
  quality_tier=excluded.quality_tier,
  adapter_name=excluded.adapter_name,
  required_environment=excluded.required_environment,
  metadata=excluded.metadata,
  updated_at=now();

insert into veto.provider_licenses(
  provider_id,license_version,commercial_use,storage_rights,
  redistribution_rights,attribution_requirements,usage_rights,notes
)
select provider_id,'UNVERIFIED-2026-08','VERIFY_PROVIDER_TERMS',
  'DERIVED_AND_OPERATIONAL_ONLY_UNTIL_VERIFIED','RESTRICTED','PROVIDER_SPECIFIC',
  'NO_RIGHTS_ASSUMED','Operator must verify current provider terms before production activation.'
from veto.providers
on conflict(provider_id,license_version) do nothing;

create table if not exists veto.instruments (
  instrument_mapping_id uuid primary key default gen_random_uuid(),
  canonical_id text not null,
  canonical_asset text not null,
  quote_currency text not null,
  asset_class text not null check (asset_class in (
    'crypto', 'equity', 'fx', 'rate', 'commodity', 'macro'
  )),
  market_type text not null check (market_type in (
    'spot', 'perpetual', 'future', 'option', 'dex_pool', 'lending', 'index', 'macro_series'
  )),
  venue text not null,
  provider_id text references veto.providers(provider_id),
  provider_symbol text not null,
  contract_type text not null default 'none',
  expiry timestamptz,
  tick_size numeric,
  contract_multiplier numeric not null default 1,
  chain text,
  base_address text,
  quote_address text,
  metadata_version text not null,
  active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue, provider_symbol, market_type)
);

create index if not exists instruments_canonical_lookup_idx
  on veto.instruments (canonical_id, venue);

create table if not exists veto.feature_definitions (
  feature_name text not null,
  calculation_version text not null,
  family text not null,
  unit text not null,
  description text not null,
  default_lookback text not null,
  required_inputs text[] not null,
  asset_modules text[] not null,
  source_code_reference text,
  deterministic boolean not null default true,
  status text not null default 'RESEARCH' check (status in (
    'RESEARCH', 'SHADOW', 'ACTIVE', 'RETIRED'
  )),
  limitations text[] not null default '{}',
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  primary key (feature_name, calculation_version)
);

create table if not exists veto.model_versions (
  engine text not null,
  version text not null,
  status text not null check (status in (
    'RESEARCH', 'SHADOW', 'CANARY', 'ACTIVE', 'RETIRED', 'ROLLED_BACK'
  )),
  created_at timestamptz not null default now(),
  created_by text not null,
  training_window tstzrange,
  feature_versions jsonb not null default '{}'::jsonb,
  validation_results jsonb not null default '{}'::jsonb,
  limitations text[] not null default '{}',
  deployment_at timestamptz,
  rollback_version text,
  source_code_reference text,
  methodology jsonb not null default '{}'::jsonb,
  primary key (engine, version)
);

create table if not exists veto.regime_snapshots (
  id uuid primary key default gen_random_uuid(),
  instrument_id text,
  observed_at timestamptz not null,
  primary_regime text not null,
  probabilities jsonb not null,
  evidence jsonb not null,
  confidence numeric not null check (confidence between 0 and 100),
  data_quality_score numeric not null check (data_quality_score between 0 and 100),
  source_feature_snapshot text not null,
  model_version text not null,
  calculation_version text not null,
  created_at timestamptz not null default now(),
  unique (instrument_id, observed_at, model_version)
);

create index if not exists regime_snapshots_lookup_idx
  on veto.regime_snapshots (instrument_id, observed_at desc);

create table if not exists veto.capital_regime_snapshots (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null,
  primary_regime text not null,
  probabilities jsonb not null,
  evidence jsonb not null,
  confidence numeric not null check (confidence between 0 and 100),
  source_snapshot_ids text[] not null,
  model_version text not null,
  created_at timestamptz not null default now(),
  unique (observed_at, model_version)
);

create table if not exists veto.market_events (
  event_id text primary key,
  title text not null,
  category text not null,
  scheduled_at timestamptz not null,
  affected_assets text[] not null,
  severity text not null check (severity in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  source text not null,
  source_reference text not null,
  confidence numeric not null check (confidence between 0 and 1),
  known_at timestamptz not null,
  verified_at timestamptz not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists market_events_schedule_idx
  on veto.market_events (scheduled_at, severity);

create table if not exists veto.data_quality_incidents (
  id uuid primary key default gen_random_uuid(),
  provider_id text references veto.providers(provider_id),
  instrument_id text,
  observation_type text,
  incident_type text not null,
  severity text not null check (severity in ('INFO', 'WARN', 'CRITICAL')),
  detected_at timestamptz not null,
  resolved_at timestamptz,
  quality_before numeric,
  quality_after numeric,
  detail text not null,
  recovery_action text,
  calculation_version text not null,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists data_quality_incidents_open_idx
  on veto.data_quality_incidents (detected_at desc)
  where resolved_at is null;

create table if not exists veto.entity_labels (
  id uuid primary key default gen_random_uuid(),
  chain text not null,
  address text not null,
  entity_type text not null,
  label text not null,
  source text not null,
  confidence numeric not null check (confidence between 0 and 1),
  last_verified_at timestamptz not null,
  method_version text not null,
  evidence_reference text not null,
  supersedes_id uuid references veto.entity_labels(id),
  created_at timestamptz not null default now(),
  unique (chain, address, source, method_version, last_verified_at)
);

create table if not exists veto.entity_clusters (
  cluster_id uuid primary key default gen_random_uuid(),
  chain text not null,
  entity_hypothesis text not null,
  confidence numeric not null check (confidence between 0 and 1),
  source text not null,
  method_version text not null,
  created_at timestamptz not null default now()
);

create table if not exists veto.entity_cluster_members (
  cluster_id uuid not null references veto.entity_clusters(cluster_id) on delete cascade,
  chain text not null,
  address text not null,
  membership_confidence numeric not null check (membership_confidence between 0 and 1),
  evidence_reference text not null,
  primary key (cluster_id, chain, address)
);

create table if not exists veto.experiment_registry (
  experiment_id uuid primary key default gen_random_uuid(),
  name text not null,
  hypothesis text not null,
  engine text not null,
  old_version text,
  new_version text not null,
  evaluation_period tstzrange not null,
  locked_metrics text[] not null,
  methodology jsonb not null,
  status text not null check (status in (
    'PLANNED', 'RUNNING', 'COMPLETED', 'REJECTED', 'PROMOTED'
  )),
  result jsonb,
  created_by text not null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists veto.research_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  name text not null,
  dataset_version text not null,
  query_hash text not null,
  object_reference text not null,
  row_count bigint not null check (row_count >= 0),
  feature_versions jsonb not null,
  decision_versions text[] not null,
  period tstzrange not null,
  privacy_review_status text not null check (privacy_review_status in (
    'PENDING', 'APPROVED_AGGREGATED', 'APPROVED_CONSENTED', 'REJECTED'
  )),
  contains_private_rows boolean not null default false,
  reproducibility_manifest jsonb not null,
  created_by text not null,
  created_at timestamptz not null default now(),
  unique (name, dataset_version)
);

create table if not exists veto.background_jobs (
  id uuid primary key default gen_random_uuid(),
  queue text not null,
  job_type text not null,
  idempotency_key text not null,
  payload jsonb not null,
  status text not null default 'PENDING' check (status in (
    'PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'DEAD_LETTER'
  )),
  priority integer not null default 100,
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 8 check (max_attempts > 0),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (queue, idempotency_key)
);

create index if not exists background_jobs_claim_idx
  on veto.background_jobs (queue, priority, available_at, created_at)
  where status in ('PENDING', 'FAILED');

-- Internal tables fail closed.  Runtime access is granted only to the dedicated
-- worker role when that role exists in the target project.
alter table veto.providers enable row level security;
alter table veto.provider_licenses enable row level security;
alter table veto.instruments enable row level security;
alter table veto.feature_definitions enable row level security;
alter table veto.model_versions enable row level security;
alter table veto.regime_snapshots enable row level security;
alter table veto.capital_regime_snapshots enable row level security;
alter table veto.market_events enable row level security;
alter table veto.data_quality_incidents enable row level security;
alter table veto.entity_labels enable row level security;
alter table veto.entity_clusters enable row level security;
alter table veto.entity_cluster_members enable row level security;
alter table veto.experiment_registry enable row level security;
alter table veto.research_snapshots enable row level security;
alter table veto.background_jobs enable row level security;

revoke all on veto.providers, veto.provider_licenses, veto.instruments,
  veto.feature_definitions, veto.model_versions, veto.regime_snapshots,
  veto.capital_regime_snapshots, veto.market_events,
  veto.data_quality_incidents, veto.entity_labels, veto.entity_clusters,
  veto.entity_cluster_members, veto.experiment_registry,
  veto.research_snapshots, veto.background_jobs
from public, anon, authenticated;

do $runtime_access$
declare
  table_name text;
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    foreach table_name in array array[
      'providers','provider_licenses','instruments','feature_definitions','model_versions',
      'regime_snapshots','capital_regime_snapshots','market_events','data_quality_incidents',
      'entity_labels','entity_clusters','entity_cluster_members','experiment_registry',
      'research_snapshots','background_jobs'
    ] loop
      execute format('grant select, insert, update, delete on veto.%I to veto_intelligence_runtime', table_name);
      execute format('drop policy if exists runtime_all on veto.%I', table_name);
      execute format(
        'create policy runtime_all on veto.%I for all to veto_intelligence_runtime using (true) with check (true)',
        table_name
      );
    end loop;
  end if;
end
$runtime_access$;

create or replace function veto.claim_background_jobs(
  p_queue text,
  p_worker text,
  p_limit integer default 25
)
returns setof veto.background_jobs
language plpgsql
security definer
set search_path = pg_catalog, veto
as $$
begin
  if p_worker is null or btrim(p_worker) = '' then
    raise exception 'worker id is required';
  end if;
  return query
  with claimable as (
    select id
    from veto.background_jobs
    where queue = p_queue
      and status in ('PENDING', 'FAILED')
      and attempts < max_attempts
      and available_at <= now()
      and (locked_at is null or locked_at < now() - interval '5 minutes')
    order by priority asc, available_at asc, created_at asc
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 25), 100))
  )
  update veto.background_jobs j
  set status = 'RUNNING',
      attempts = attempts + 1,
      locked_at = now(),
      locked_by = p_worker
  from claimable c
  where j.id = c.id
  returning j.*;
end
$$;

revoke all on function veto.claim_background_jobs(text, text, integer)
  from public, anon, authenticated;

do $job_grant$
begin
  if exists (select 1 from pg_roles where rolname = 'veto_intelligence_runtime') then
    grant execute on function veto.claim_background_jobs(text, text, integer)
      to veto_intelligence_runtime;
  end if;
end
$job_grant$;

-- Safe non-user metadata for the product's Data Core surface.  This is an
-- implementation catalog, not a live-health claim.
create table if not exists public.veto_data_core_catalog (
  component_id text primary key,
  component_name text not null,
  layer text not null,
  implementation_state text not null,
  capabilities text[] not null default '{}',
  data_rights_status text not null,
  truth text not null,
  updated_at timestamptz not null default now()
);

alter table public.veto_data_core_catalog enable row level security;
revoke all on public.veto_data_core_catalog from public, anon, authenticated;
grant select on public.veto_data_core_catalog to anon, authenticated;
drop policy if exists data_core_catalog_read on public.veto_data_core_catalog;
create policy data_core_catalog_read
  on public.veto_data_core_catalog for select to anon, authenticated using (true);

insert into public.veto_data_core_catalog(
  component_id, component_name, layer, implementation_state, capabilities,
  data_rights_status, truth
) values
  ('bybit-primary', 'Bybit primary collector', 'DATA_COLLECTION', 'LIVE_CODE', array['trades','L50 book','liquidations'], 'TERMS_REVIEW_REQUIRED', 'Primary V80 WebSocket collector; runtime health is reported separately.'),
  ('multi-venue-streams', 'Auxiliary public stream adapters', 'DATA_COLLECTION', 'OPT_IN_READY', array['Binance','OKX','Coinbase','Deribit','Hyperliquid'], 'PROVIDER_SPECIFIC', 'Adapters persist raw and normalized events only when ClickHouse and VETO_AUX_STREAM_VENUES are configured.'),
  ('normalization', 'Canonical normalization', 'NORMALIZATION', 'IMPLEMENTED', array['identity','sequence gaps','duplicates','clock checks'], 'VETO_DERIVED', 'Provider symbols remain traceable to canonical instruments and raw payloads.'),
  ('feature-store', 'Versioned feature store', 'FEATURE_STORE', 'IMPLEMENTED', array['price','liquidity','flow','derivatives','options'], 'VETO_DERIVED', 'Every persisted feature carries calculation version, lookback, inputs and quality.'),
  ('regime-engine', 'Probabilistic regime engine', 'REGIME_ENGINE', 'IMPLEMENTED', array['market regimes','capital regimes'], 'VETO_DERIVED', 'Regime probabilities are state scores and are not profit probabilities.'),
  ('outcome-core', 'Decision outcome core', 'OUTCOME_ENGINE', 'IMPLEMENTED_SCHEMA', array['MFE','MAE','counterfactuals','corrections'], 'PRIVATE_OR_VETO_DERIVED', 'Outcome calculation code and durable contracts exist; jobs require the deployed worker and data plane.'),
  ('clickhouse', 'Raw analytical data plane', 'RAW_DATA', 'INFRA_REQUIRED', array['raw payloads','normalized observations','feature history','regime history'], 'PROVIDER_SPECIFIC', 'No high-frequency fallback into Supabase is permitted.')
on conflict(component_id) do update set
  component_name = excluded.component_name,
  layer = excluded.layer,
  implementation_state = excluded.implementation_state,
  capabilities = excluded.capabilities,
  data_rights_status = excluded.data_rights_status,
  truth = excluded.truth,
  updated_at = now();
