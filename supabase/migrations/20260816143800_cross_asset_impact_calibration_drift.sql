create table if not exists veto.cross_asset_impact_calibration_drift_assessments (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  state text not null check (state in ('STABLE','WATCH','RECALIBRATE','INSUFFICIENT','CONTAMINATED')),
  effective_sample_weight numeric not null,
  recent_multiplier numeric not null,
  historical_multiplier numeric not null,
  drift_ratio numeric not null,
  old_weight_share numeric not null,
  recommended_participation_multiplier numeric not null,
  reason text not null
);

create table if not exists veto.cross_asset_impact_calibration_drift_gate_decisions (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  symbol text not null,
  venue text not null,
  context_key text not null,
  action text not null check (action in ('KEEP','REDUCE','HOLD','BLOCK')),
  upstream_participation_cap numeric not null,
  participation_cap numeric not null,
  reason text not null
);

create index if not exists idx_impact_calibration_drift_latest
  on veto.cross_asset_impact_calibration_drift_assessments(symbol, venue, context_key, observed_at desc);
