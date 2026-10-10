-- H024: SOURCE QUOTES OBSERVED AFTER FUTURE VETO DECISIONS (not event-time fills).
-- A fresh external API order-book snapshot is an *independent provider report*,
-- not an exchange-signed trade, synchronized execution quote or realized PnL.
begin;
create schema if not exists veto;
create extension if not exists pgcrypto;
create table if not exists public.veto_research_h024_protocol(
 protocol_id text primary key check(protocol_id='VETO-H024-POST-EVENT-PUBLIC-L2-V1'),
 registered_at timestamptz not null,
 first_eligible_created_at timestamptz not null,
 frozen_rules jsonb not null,
 independent_exchange_signature boolean not null default false check(independent_exchange_signature=false),
 executed_order boolean not null default false check(executed_order=false),
 validated_alpha boolean not null default false check(validated_alpha=false),
 check(first_eligible_created_at>=registered_at+interval '2 minutes')
);
create table if not exists public.veto_research_h024_quote(
 proof_id uuid not null references public.veto_research_h021_events(proof_id),
 protocol_id text not null references public.veto_research_h024_protocol(protocol_id)
   check(protocol_id='VETO-H024-POST-EVENT-PUBLIC-L2-V1'),
 venue text not null check(venue in ('BINANCE_USDM','HYPERLIQUID')),
 symbol text not null check(symbol in ('BTC','ETH','SOL')),
 provider_symbol text not null,
 provider_time timestamptz not null,
 captured_at timestamptz not null default clock_timestamp(),
 bid_price numeric(28,12) not null check(bid_price>0),
 ask_price numeric(28,12) not null check(ask_price>=bid_price),
 bid_quantity numeric(28,12) not null check(bid_quantity>0),
 ask_quantity numeric(28,12) not null check(ask_quantity>0),
 spread_bps numeric(16,8) not null check(spread_bps>=0 and spread_bps<=1000),
 body_sha256 text not null check(body_sha256~'^[a-f0-9]{64}$'),
 body_raw text not null check(length(body_raw)>20 and length(body_raw)<=40000),
 evidence_label text not null default 'POST_EVENT_PUBLIC_BOOK_NOT_FILL'
  check(evidence_label='POST_EVENT_PUBLIC_BOOK_NOT_FILL'),
 exchange_signed boolean not null default false check(exchange_signed=false),
 executed_order boolean not null default false check(executed_order=false),
 validated_alpha boolean not null default false check(validated_alpha=false),
 primary key(proof_id,venue)
);
create index if not exists h024_quote_recent_idx on public.veto_research_h024_quote(symbol,captured_at desc);
create or replace function veto.h024_immutable_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin raise exception 'H024_IMMUTABLE_PROSPECTIVE_RECEIPT';end;
$$;
drop trigger if exists h024_protocol_immutable on public.veto_research_h024_protocol;
create trigger h024_protocol_immutable before update or delete on public.veto_research_h024_protocol
for each row execute function veto.h024_immutable_guard();
drop trigger if exists h024_quote_immutable on public.veto_research_h024_quote;
create trigger h024_quote_immutable before update or delete on public.veto_research_h024_quote
for each row execute function veto.h024_immutable_guard();

create or replace function veto.h024_quote_provenance()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  now_db timestamptz:=clock_timestamp();
  published timestamptz;
  registered_start timestamptz;
  original_symbol text;
  raw jsonb;
  raw_bid numeric;
  raw_ask numeric;
  raw_bid_sz numeric;
  raw_ask_sz numeric;
  raw_epoch_ms bigint;
  actual_bps numeric;
begin
  new.captured_at=now_db;
  select p.first_eligible_created_at into registered_start
  from public.veto_research_h024_protocol p where p.protocol_id=new.protocol_id;
  select e.ledger_created_at,e.symbol into published,original_symbol
  from public.veto_research_h021_events e where e.proof_id=new.proof_id;
  if registered_start is null or published is null or published<registered_start or
     new.symbol<>original_symbol or published>now_db-interval '5 seconds' or
     now_db-published>interval '180 seconds' then
    raise exception 'H024_NOT_FRESH_PROSPECTIVE_H021_EVENT';
  end if;
  if new.provider_time<published or
    new.provider_time>now_db+interval '3 seconds' or
    now_db-new.provider_time>interval '15 seconds' then
    raise exception 'H024_STALE_OR_PRE_EVENT_PROVIDER_QUOTE';
  end if;
  if encode(extensions.digest(convert_to(new.body_raw,'UTF8'),'sha256'),'hex')<>new.body_sha256 then
    raise exception 'H024_RAW_BODY_DIGEST_MISMATCH';
  end if;
  raw:=new.body_raw::jsonb;
  if jsonb_typeof(raw)<>'object' then raise exception 'H024_BODY_NONOBJECT';end if;
  if new.venue='BINANCE_USDM' then
    if new.provider_symbol<>(new.symbol || 'USDT') or
       jsonb_typeof(raw->'bids')<>'array' or
       jsonb_typeof(raw->'asks')<>'array' then
       raise exception 'H024_BINANCE_INVALID_BOOK';
    end if;
    raw_epoch_ms:=(raw->>'T')::bigint;
    raw_bid:=(raw->'bids'->0->>0)::numeric;
    raw_ask:=(raw->'asks'->0->>0)::numeric;
    raw_bid_sz:=(raw->'bids'->0->>1)::numeric;
    raw_ask_sz:=(raw->'asks'->0->>1)::numeric;
  elsif new.venue='HYPERLIQUID' then
    if new.provider_symbol<>new.symbol or raw->>'coin'<>new.symbol or
      jsonb_typeof(raw->'levels')<>'array' then
      raise exception 'H024_HYPERLIQUID_INVALID_BOOK';
    end if;
    raw_epoch_ms:=(raw->>'time')::bigint;
    raw_bid:=(raw->'levels'->0->0->>'px')::numeric;
    raw_ask:=(raw->'levels'->1->0->>'px')::numeric;
    raw_bid_sz:=(raw->'levels'->0->0->>'sz')::numeric;
    raw_ask_sz:=(raw->'levels'->1->0->>'sz')::numeric;
  else
    raise exception 'H024_DISALLOWED_VENUE';
  end if;
  if raw_epoch_ms is null or raw_epoch_ms<0 or
    abs(extract(epoch from(new.provider_time-pg_catalog.to_timestamp(raw_epoch_ms::double precision/1000.0))))>0.001 or
    raw_bid is null or raw_ask is null or raw_bid_sz is null or raw_ask_sz is null or
    raw_bid<>new.bid_price or raw_ask<>new.ask_price or
    raw_bid_sz<>new.bid_quantity or raw_ask_sz<>new.ask_quantity or
    raw_bid<=0 or raw_ask<raw_bid or raw_bid_sz<=0 or raw_ask_sz<=0 then
    raise exception 'H024_PROVIDER_BOOK_TOP_ROW_NOT_MATCHED';
  end if;
  actual_bps=10000*(raw_ask-raw_bid)/((raw_ask+raw_bid)/2);
  if abs(actual_bps-new.spread_bps)>0.00000002 then
    raise exception 'H024_SPREAD_NOT_REPRODUCIBLE';
  end if;
  return new;
end;
$$;
drop trigger if exists h024_quote_guard on public.veto_research_h024_quote;
create trigger h024_quote_guard before insert on public.veto_research_h024_quote
for each row execute function veto.h024_quote_provenance();

alter table public.veto_research_h024_protocol enable row level security;
alter table public.veto_research_h024_quote enable row level security;
drop policy if exists h024_protocol_public_read on public.veto_research_h024_protocol;
drop policy if exists h024_quote_public_read on public.veto_research_h024_quote;
create policy h024_protocol_public_read on public.veto_research_h024_protocol for select to anon,authenticated using(true);
create policy h024_quote_public_read on public.veto_research_h024_quote for select to anon,authenticated using(true);
revoke all on public.veto_research_h024_protocol from public,anon,authenticated;
revoke all on public.veto_research_h024_quote from public,anon,authenticated;
grant select on public.veto_research_h024_protocol to anon,authenticated;
grant select on public.veto_research_h024_quote to anon,authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname='veto_worker') then
   execute 'grant select on public.veto_research_h021_events to veto_worker';
   execute 'drop policy if exists h024_h021_worker_reader on public.veto_research_h021_events';
   execute 'create policy h024_h021_worker_reader on public.veto_research_h021_events for select to veto_worker using(true)';
   execute 'grant select on public.veto_research_h024_protocol to veto_worker';
   execute 'grant select,insert on public.veto_research_h024_quote to veto_worker';
   execute 'drop policy if exists h024_worker_read on public.veto_research_h024_quote';
   execute 'create policy h024_worker_read on public.veto_research_h024_quote for select to veto_worker using(true)';
   execute 'drop policy if exists h024_worker_insert on public.veto_research_h024_quote';
   execute 'create policy h024_worker_insert on public.veto_research_h024_quote for insert to veto_worker with check(true)';
  end if;
end;
$$;
-- Existing public H021 original event ledger is SELECT-available to worker.
do $$
declare t timestamptz:=clock_timestamp();
begin
 insert into public.veto_research_h024_protocol
 (protocol_id,registered_at,first_eligible_created_at,frozen_rules)
 values ('VETO-H024-POST-EVENT-PUBLIC-L2-V1',t,t+interval '2 minutes',
 '{"assetUniverse":["BTC","ETH","SOL"],"publicVenues":["BINANCE_USDM","HYPERLIQUID"],"postEventAgeMaxSeconds":180,"providerFreshnessMaxSeconds":15,"maxProviderBooksPerEvent":2,"purpose":"POST_EVENT_L2_SPREAD_OBSERVATION_ONLY","venueIndependentSignature":false,"bidAskExecutabilityUnverified":true,"fundingIncluded":false,"riskOrTradeAuthority":false}'::jsonb)
 on conflict(protocol_id) do nothing;
end;
$$;
comment on table public.veto_research_h024_quote is
 'Prospectively captured PUBLIC L2 quotes 5-180 sec AFTER VETO-published decision; provider-reported and not signed, tradable fills, avoided losses or model evidence.';
commit;