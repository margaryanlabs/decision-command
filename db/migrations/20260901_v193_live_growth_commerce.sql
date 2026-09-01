-- V193: VETO LIVE growth + commerce read models.
-- Public multimodel rows expose only market-level model evidence. Payment and
-- entitlement tables remain server-only behind RLS/service-role access.

begin;

create table if not exists public.veto_multimodel_latest (
  instrument_id text not null,
  provider text not null,
  observed_at timestamptz not null,
  model_version text not null,
  signal_name text not null,
  direction_score numeric check(direction_score is null or (direction_score >= -1 and direction_score <= 1)),
  confidence numeric not null check(confidence >= 0 and confidence <= 100),
  uncertainty numeric check(uncertainty is null or (uncertainty >= 0 and uncertainty <= 1)),
  horizon text not null,
  evidence_reference text not null,
  metadata jsonb not null default '{}'::jsonb check(jsonb_typeof(metadata)='object'),
  primary key(instrument_id, provider)
);

create index if not exists idx_veto_multimodel_latest_observed
  on public.veto_multimodel_latest(observed_at desc);

alter table public.veto_multimodel_latest enable row level security;
revoke all on public.veto_multimodel_latest from anon, authenticated;
grant select on public.veto_multimodel_latest to anon, authenticated;
drop policy if exists veto_multimodel_latest_read on public.veto_multimodel_latest;
create policy veto_multimodel_latest_read
  on public.veto_multimodel_latest
  for select to anon, authenticated
  using (true);

create or replace function veto.sync_multimodel_public_readmodel()
returns trigger
language plpgsql
security definer
set search_path=public,veto
as $$
begin
  insert into public.veto_multimodel_latest(
    instrument_id, provider, observed_at, model_version, signal_name,
    direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
  ) values (
    new.instrument_id, new.provider, new.observed_at, new.model_version, new.signal_name,
    new.direction_score, new.confidence, new.uncertainty, new.horizon,
    new.evidence_reference,
    jsonb_build_object(
      'provider_contract', new.metadata->'provider_contract',
      'diagnostics', coalesce(new.metadata->'diagnostics', '{}'::jsonb),
      'trajectory', coalesce(new.metadata->'trajectory', '[]'::jsonb),
      'grants_decision_authority', false,
      'grants_execution_authority', false
    )
  )
  on conflict(instrument_id, provider) do update set
    observed_at=excluded.observed_at,
    model_version=excluded.model_version,
    signal_name=excluded.signal_name,
    direction_score=excluded.direction_score,
    confidence=excluded.confidence,
    uncertainty=excluded.uncertainty,
    horizon=excluded.horizon,
    evidence_reference=excluded.evidence_reference,
    metadata=excluded.metadata
  where excluded.observed_at >= public.veto_multimodel_latest.observed_at;
  return new;
end $$;

revoke all on function veto.sync_multimodel_public_readmodel() from public, anon, authenticated;

drop trigger if exists trg_veto_multimodel_public_readmodel on veto.multimodel_evidence;
create trigger trg_veto_multimodel_public_readmodel
after insert or update on veto.multimodel_evidence
for each row execute function veto.sync_multimodel_public_readmodel();

insert into public.veto_multimodel_latest(
  instrument_id, provider, observed_at, model_version, signal_name,
  direction_score, confidence, uncertainty, horizon, evidence_reference, metadata
)
select distinct on (instrument_id, provider)
  instrument_id,
  provider,
  observed_at,
  model_version,
  signal_name,
  direction_score,
  confidence,
  uncertainty,
  horizon,
  evidence_reference,
  jsonb_build_object(
    'provider_contract', metadata->'provider_contract',
    'diagnostics', coalesce(metadata->'diagnostics', '{}'::jsonb),
    'trajectory', coalesce(metadata->'trajectory', '[]'::jsonb),
    'grants_decision_authority', false,
    'grants_execution_authority', false
  )
from veto.multimodel_evidence
order by instrument_id, provider, observed_at desc
on conflict(instrument_id, provider) do update set
  observed_at=excluded.observed_at,
  model_version=excluded.model_version,
  signal_name=excluded.signal_name,
  direction_score=excluded.direction_score,
  confidence=excluded.confidence,
  uncertainty=excluded.uncertainty,
  horizon=excluded.horizon,
  evidence_reference=excluded.evidence_reference,
  metadata=excluded.metadata
where excluded.observed_at >= public.veto_multimodel_latest.observed_at;

create table if not exists public.veto_payment_orders (
  order_id text primary key,
  user_id uuid,
  provider text not null check(provider in ('NOWPAYMENTS')),
  plan_id text not null,
  price_amount numeric not null check(price_amount > 0),
  price_currency text not null default 'usd',
  pay_currency text,
  provider_payment_id text unique,
  pay_address text,
  pay_amount numeric,
  payment_status text not null default 'created',
  provider_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists idx_veto_payment_orders_user_created
  on public.veto_payment_orders(user_id, created_at desc);
create index if not exists idx_veto_payment_orders_status
  on public.veto_payment_orders(payment_status, updated_at desc);

alter table public.veto_payment_orders enable row level security;
revoke all on public.veto_payment_orders from anon, authenticated;

create table if not exists public.veto_entitlements (
  entitlement_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  plan_id text not null,
  source_provider text not null check(source_provider in ('NOWPAYMENTS')),
  source_order_id text not null references public.veto_payment_orders(order_id) on delete restrict,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active' check(status in ('active','expired','revoked')),
  created_at timestamptz not null default now(),
  unique(user_id, source_order_id)
);

create index if not exists idx_veto_entitlements_user_expiry
  on public.veto_entitlements(user_id, expires_at desc);

alter table public.veto_entitlements enable row level security;
revoke all on public.veto_entitlements from anon, authenticated;

comment on table public.veto_multimodel_latest is
  'Public market-model evidence for VETO LIVE. External models are sensors only and never carry decision/execution authority.';
comment on table public.veto_payment_orders is
  'Server-only NOWPayments order ledger. No client-side write access.';
comment on table public.veto_entitlements is
  'Server-issued paid product access created only after verified finished payment events.';

commit;
