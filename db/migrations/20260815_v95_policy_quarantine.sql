create schema if not exists veto;

create table if not exists veto.context_drift_assessments (
  id uuid primary key default gen_random_uuid(),
  exchange text not null,
  symbol text not null,
  policy_id text,
  regime text,
  volatility_bucket text,
  liquidity_bucket text,
  session_bucket text,
  drift_state text not null check (drift_state in ('IN_DISTRIBUTION','WATCH','OOD')),
  drift_score numeric not null,
  breached_features jsonb not null default '[]'::jsonb,
  reason text not null,
  observed_at timestamptz not null default now()
);

create table if not exists veto.policy_quarantine_state (
  exchange text not null,
  symbol text not null,
  policy_id text not null,
  context_key text not null,
  quarantine_state text not null check (quarantine_state in ('ALLOW','REDUCE','QUARANTINE')),
  allocation_cap numeric not null,
  fresh_shadow_observations integer not null default 0,
  reason text not null,
  updated_at timestamptz not null default now(),
  primary key(exchange, symbol, policy_id, context_key)
);

create index if not exists idx_context_drift_recent
  on veto.context_drift_assessments(exchange, symbol, observed_at desc);
