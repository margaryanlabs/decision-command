create table if not exists veto.cross_asset_impact_model_calibrations (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  calibration_state text not null check (calibration_state in ('CALIBRATED','WATCH','INSUFFICIENT','CONTAMINATED')),
  slippage_multiplier numeric not null,
  impact_multiplier numeric not null,
  participation_multiplier numeric not null,
  sample_count integer not null,
  unique_provenance_count integer not null,
  reason text not null
);

create table if not exists veto.cross_asset_impact_calibration_gate_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  action text not null check (action in ('APPLY','HOLD','BLOCK')),
  base_expected_slippage_bps numeric not null,
  calibrated_slippage_bps numeric not null,
  base_expected_impact_bps numeric not null,
  calibrated_impact_bps numeric not null,
  upstream_participation_cap numeric not null,
  participation_cap numeric not null,
  calibration_id uuid references veto.cross_asset_impact_model_calibrations(id),
  reason text not null
);

create index if not exists idx_cross_asset_impact_calibration_latest
  on veto.cross_asset_impact_model_calibrations(symbol, venue, context_key, observed_at desc);
