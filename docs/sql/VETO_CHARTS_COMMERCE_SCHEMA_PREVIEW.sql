-- VETO CHARTS — COMMERCE SCHEMA REVIEW DRAFT
-- NOT A MIGRATION. DO NOT APPLY TO LIVE SUPABASE UNTIL TESTS + REVIEW.
-- Target ONLY: LABS2 / veto-charts / project zomtqhwbkzvgbaxfzxvs.
-- VETO Intelligence database and public.vc_entitlements remain UNCHANGED.
--
-- Before applying: generate a timestamped migration with
-- 'supabase migration new vc_billing_foundation' in a checked-out repo.
-- This file is a review specification, NOT a runnable instruction.

begin;

create table if not exists public.vc_billing_orders (
  order_id text primary key
    check (order_id ~ '^vc_(plus|pro|research)_(monthly|annual)_[0-9a-f-]{36}$'),
  user_id uuid not null references auth.users(id) on delete restrict,
  plan_code text not null check (plan_code in ('PLUS','PRO','RESEARCH')),
  billing_cycle text not null check (billing_cycle in ('monthly','annual')),
  price_usd_cents integer not null check (price_usd_cents > 0 and price_usd_cents <= 10000000),
  price_currency text not null default 'usd' check (price_currency = 'usd'),
  pay_currency text not null check (pay_currency ~ '^[a-z0-9]{2,20}$'),
  provider text not null default 'NOWPAYMENTS' check (provider = 'NOWPAYMENTS'),
  provider_payment_id text unique check (
    provider_payment_id is null or provider_payment_id ~ '^[0-9]{1,32}$'
  ),
  status text not null default 'created'
    check (status in ('created','waiting','confirming','confirmed','sending',
      'partially_paid','finished','failed','expired','refunded')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vc_billing_order_finished_requires_timestamp
    check (status <> 'finished' or completed_at is not null)
);

create index if not exists vc_billing_orders_owner_recent_idx
  on public.vc_billing_orders(user_id, created_at desc);

-- Projection only. A separate atomic server-owned transaction is REQUIRED
-- before this table can reflect confirmed payments.
create table if not exists public.vc_billing_memberships (
  user_id uuid primary key references auth.users(id) on delete restrict,
  plan_code text not null check (plan_code in ('PLUS','PRO','RESEARCH')),
  billing_cycle text not null check (billing_cycle in ('monthly','annual')),
  status text not null check (status in ('active','cancel_at_period_end','expired','revoked')),
  source_order_id text not null unique references public.vc_billing_orders(order_id),
  active_from timestamptz not null,
  active_until timestamptz not null,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint vc_billing_membership_duration check (active_until > active_from)
);

-- Only hashes and minimal provider state, NOT full callback payloads or wallet
-- addresses. This table is server-only and never exposed to customer roles.
create table if not exists public.vc_billing_events (
  id bigint generated always as identity primary key,
  order_id text not null references public.vc_billing_orders(order_id) on delete restrict,
  provider_payment_id text not null,
  provider_state text not null
    check (provider_state in ('waiting','confirming','confirmed','sending',
      'partially_paid','finished','failed','expired','refunded')),
  payload_sha256 text not null check (payload_sha256 ~ '^[a-f0-9]{64}$'),
  received_at timestamptz not null default now(),
  unique (order_id, payload_sha256)
);

-- Capacity is guaranteed by unique seat numbers, not a frontend counter.
-- This is a PREPARED table only; the preview does not allocate any seats.
create table if not exists public.vc_billing_founding_seats (
  seat_number smallint primary key check (seat_number between 1 and 100),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  source_order_id text not null unique references public.vc_billing_orders(order_id),
  assigned_at timestamptz not null default now(),
  special_price_until timestamptz not null
);

alter table public.vc_billing_orders enable row level security;
alter table public.vc_billing_memberships enable row level security;
alter table public.vc_billing_events enable row level security;
alter table public.vc_billing_founding_seats enable row level security;

-- REVOKE must accompany RLS: Supabase public tables may inherit write grants.
revoke all on table public.vc_billing_orders from public, anon, authenticated;
revoke all on table public.vc_billing_memberships from public, anon, authenticated;
revoke all on table public.vc_billing_events from public, anon, authenticated;
revoke all on table public.vc_billing_founding_seats from public, anon, authenticated;

-- Billing order + membership status: OWNER read-only.
-- Customer cannot mark an order paid or grant their own subscription.
grant select on table public.vc_billing_orders to authenticated;
grant select on table public.vc_billing_memberships to authenticated;
create policy "vc_billing_order_owner_read"
  on public.vc_billing_orders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "vc_billing_membership_owner_read"
  on public.vc_billing_memberships for select to authenticated
  using ((select auth.uid()) = user_id);

-- No client policy whatsoever for provider events or private founding seats.
-- Add explicit service_role grants even on projects with custom default grants.
grant select, insert, update, delete on table public.vc_billing_orders to service_role;
grant select, insert, update, delete on table public.vc_billing_memberships to service_role;
grant select, insert, update, delete on table public.vc_billing_events to service_role;
grant select, insert, update, delete on table public.vc_billing_founding_seats to service_role;
grant usage, select on sequence public.vc_billing_events_id_seq to service_role;
revoke all on sequence public.vc_billing_events_id_seq from public, anon, authenticated;

commit;

-- Future implementation must add a SERVER-SIDE ATOMIC verified-payment
-- settlement transaction with idempotency and concurrent callback protection.
-- Do not use client .upsert() to grant membership. No unsigned request may
-- make these rows paid. Keep existing vc_entitlements in place until migration.
