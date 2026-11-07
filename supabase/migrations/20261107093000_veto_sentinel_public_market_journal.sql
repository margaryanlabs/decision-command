-- VETO Sentinel V57 public-market journal. Review-only until DB restored.
-- OBSERVED MARKET DATA ONLY; no identities, wallets, chat ids or order rights.
-- Writer: server-only Supabase service_role. Reader: public bounded history.
create table if not exists public.veto_sentinel_events (
  event_id text primary key check (event_id ~ '^[0-9a-f]{64}$'),
  venue text not null default 'Hyperliquid' check (venue = 'Hyperliquid'),
  symbol text not null check (symbol in ('BTC','ETH','SOL')),
  kind text not null check (kind in ('LARGE_PRINT','SUSTAINED_BOOK_IMBALANCE')),
  side text not null check (side in ('B','A')),
  price numeric(26,8) not null check (price > 0),
  quote_notional numeric(30,2) not null check (quote_notional >= 100000),
  source_time timestamptz not null,
  observed_at timestamptz not null default now(),
  message_code text not null check (message_code in
    ('LARGE_EXECUTED_TRADE','RESTING_BID_HEAVY','RESTING_ASK_HEAVY')),
  delivery_state text not null default 'DISABLED' check
    (delivery_state in ('DISABLED','PENDING','SENT','FAILED','EXPIRED')),
  delivery_attempts smallint not null default 0 check
    (delivery_attempts between 0 and 3),
  constraint veto_sentinel_source_age check
    (source_time <= observed_at + interval '1 second' and
     source_time >= observed_at - interval '8 seconds')
);
create index if not exists veto_sentinel_recent_idx
  on public.veto_sentinel_events (symbol, observed_at desc);
create index if not exists veto_sentinel_delivery_idx
  on public.veto_sentinel_events (observed_at asc)
  where delivery_state='PENDING';
alter table public.veto_sentinel_events enable row level security;
revoke all on table public.veto_sentinel_events from public,anon,authenticated;
grant select on table public.veto_sentinel_events to anon,authenticated;
grant select,insert,update,delete on table public.veto_sentinel_events to service_role;
drop policy if exists veto_sentinel_public_recent_read on public.veto_sentinel_events;
create policy veto_sentinel_public_recent_read
  on public.veto_sentinel_events for select to anon,authenticated
  using (observed_at >= now() - interval '30 days');

create table if not exists public.veto_sentinel_status (
  symbol text primary key check (symbol in ('BTC','ETH','SOL')),
  venue text not null default 'Hyperliquid' check (venue='Hyperliquid'),
  source_channel text not null default 'L2_BOOK' check (source_channel='L2_BOOK'),
  state text not null check (state in ('OBSERVING','DEGRADED','STARTING')),
  last_message_at timestamptz,
  checked_at timestamptz not null default now(),
  source_rule text not null default 'FRESH_EXCHANGE_L2_TIME_ONLY'
    check (source_rule='FRESH_EXCHANGE_L2_TIME_ONLY'),
  trading_authorized boolean not null default false check (trading_authorized=false)
);
alter table public.veto_sentinel_status enable row level security;
revoke all on table public.veto_sentinel_status from public,anon,authenticated;
grant select on table public.veto_sentinel_status to anon,authenticated;
grant select,insert,update,delete on table public.veto_sentinel_status to service_role;
drop policy if exists veto_sentinel_status_public_read on public.veto_sentinel_status;
create policy veto_sentinel_status_public_read
  on public.veto_sentinel_status for select to anon,authenticated
  using (true);

-- Explicitly prevent public writes by anon/authenticated, including UPSERT.
-- Any future notification subscriber identity must live in private tables,
-- not these public-market projections.
