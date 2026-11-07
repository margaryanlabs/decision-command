-- VETO Charts Market Memory V1 — REVIEW ONLY; not applied automatically.
-- The application server recomputes snapshots from fresh exchange candles.
-- No browser writes and no anonymous/authenticated Data API access.
begin;

create table if not exists public.veto_chart_prospective_receipts (
  receipt_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  issued_at_ms bigint not null check (issued_at_ms > 0),
  observed_close_at timestamptz not null,
  symbol text not null check (symbol in ('BTC', 'ETH', 'SOL')),
  timeframe text not null check (timeframe in ('5m','15m','1h','4h','1d')),
  source text not null check (source = 'Hyperliquid/candleSnapshot'),
  methodology text not null check (methodology = 'veto-market-memory/1.0'),
  horizon_bars smallint not null check (horizon_bars = 12),
  observed_price numeric not null check (observed_price > 0),
  source_sha256 text not null check (source_sha256 ~ '^[0-9a-f]{64}$'),
  receipt_sha256 text not null check (receipt_sha256 ~ '^[0-9a-f]{64}$'),
  source_bars jsonb not null check (
    jsonb_typeof(source_bars) = 'array'
    and jsonb_array_length(source_bars) between 65 and 250
  ),
  hypotheses jsonb not null check (
    jsonb_typeof(hypotheses) = 'array'
    and jsonb_array_length(hypotheses) between 1 and 3
  ),
  check (observed_close_at <= recorded_at),
  check (to_timestamp(issued_at_ms / 1000.0) > observed_close_at),
  check (to_timestamp(issued_at_ms / 1000.0) <= recorded_at + interval '30 seconds'),
  check (recorded_at < observed_close_at + case timeframe
    when '5m' then interval '5 minutes'
    when '15m' then interval '15 minutes'
    when '1h' then interval '1 hour'
    when '4h' then interval '4 hours'
    else interval '1 day'
  end),
  unique (owner_id, symbol, timeframe, observed_close_at)
);

create index if not exists veto_chart_prospective_owner_time_idx
  on public.veto_chart_prospective_receipts(owner_id, recorded_at desc);
create index if not exists veto_chart_prospective_symbol_close_idx
  on public.veto_chart_prospective_receipts(symbol, timeframe, observed_close_at desc);

-- Reserved for independently verified closed-bar outcome receipts.
-- No outcome write endpoint is enabled until prospective evaluator QA.
create table if not exists public.veto_chart_prospective_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.veto_chart_prospective_receipts(receipt_id),
  direction text not null check (direction in ('bullish','bearish','neutral')),
  result text not null check (result in (
    'CENSORED','TRIGGERED','TRIGGERED_THEN_INVALIDATED',
    'INVALIDATED_BEFORE_TRIGGER','NOT_TRIGGERED',
    'RANGE_HELD','RANGE_BROKEN'
  )),
  recorded_at timestamptz not null default clock_timestamp(),
  evaluated_through timestamptz not null,
  observed_source text not null check (observed_source = 'Hyperliquid/candleSnapshot'),
  observation_sha256 text not null check (observation_sha256 ~ '^[0-9a-f]{64}$'),
  future_bars jsonb not null check (
    jsonb_typeof(future_bars) = 'array'
    and jsonb_array_length(future_bars) between 0 and 12
  ),
  methodology text not null check (methodology = 'veto-market-memory-evaluator/1.0'),
  unique (receipt_id, direction)
);

-- Even a privileged REST role cannot silently rewrite historical receipts.
-- Migration owner can administer schema, but application roles get insert-only.
create or replace function public.veto_chart_memory_block_mutation()
returns trigger language plpgsql security invoker
set search_path = ''
as $$
begin
  raise exception 'VETO_CHART_MEMORY_APPEND_ONLY' using errcode = '23514';
end
$$;

-- No direct Data API invocation of the maintenance-only trigger function.
revoke all on function public.veto_chart_memory_block_mutation()
  from public, anon, authenticated;

drop trigger if exists veto_chart_memory_receipt_immutable
  on public.veto_chart_prospective_receipts;
create trigger veto_chart_memory_receipt_immutable
before update or delete on public.veto_chart_prospective_receipts
for each row execute function public.veto_chart_memory_block_mutation();

drop trigger if exists veto_chart_memory_outcome_immutable
  on public.veto_chart_prospective_outcomes;
create trigger veto_chart_memory_outcome_immutable
before update or delete on public.veto_chart_prospective_outcomes
for each row execute function public.veto_chart_memory_block_mutation();

alter table public.veto_chart_prospective_receipts enable row level security;
alter table public.veto_chart_prospective_outcomes enable row level security;
revoke all on public.veto_chart_prospective_receipts from public, anon, authenticated;
revoke all on public.veto_chart_prospective_outcomes from public, anon, authenticated;
grant select, insert on public.veto_chart_prospective_receipts to service_role;
grant select, insert on public.veto_chart_prospective_outcomes to service_role;
revoke update, delete, truncate on public.veto_chart_prospective_receipts from service_role;
revoke update, delete, truncate on public.veto_chart_prospective_outcomes from service_role;

comment on table public.veto_chart_prospective_receipts is
 'Server-recorded prospective chart hypotheses. Not a forecast track record or validated P&L. Store evidence before future outcomes.';
comment on table public.veto_chart_prospective_outcomes is
 'Append-only future closed-bar observations; empty until a validated evaluator is deployed. No claimed win rate.';
commit;
