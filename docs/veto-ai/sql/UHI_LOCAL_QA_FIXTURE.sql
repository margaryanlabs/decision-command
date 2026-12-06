-- Synthetic local test fixture ONLY; never apply in Supabase or a real database.
-- Represents columns used by UHI, not the actual VETO billing migration.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users (
 id uuid primary key, email text, email_confirmed_at timestamptz, is_anonymous boolean not null default false
);
create table public.vc_billing_orders (
 order_id text primary key, user_id uuid not null, plan_code text not null,
 billing_cycle text not null, status text not null, price_currency text not null,
 price_usd_cents integer not null, provider text not null default 'NOWPAYMENTS',
 pay_currency text, pay_amount text,
 provider_payment_id text unique, completed_at timestamptz,
 paid_period_from timestamptz, paid_period_until timestamptz
);
create table public.vc_billing_memberships (
 user_id uuid primary key, plan_code text not null, billing_cycle text not null,
 status text not null, active_from timestamptz, active_until timestamptz,
 source_order_id text
);
create table public.vc_billing_events (
 order_id text not null references public.vc_billing_orders(order_id),
 provider_payment_id text not null, state text not null,
 payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
 primary key(order_id,payload_sha256)
);
