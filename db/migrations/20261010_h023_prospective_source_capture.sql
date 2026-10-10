-- H023 / PROSPECTIVE EXTERNAL BTC SOURCE CAPTURE
-- Only new future, fully closed hourly candles from TWO fixed venue feeds.
-- This is provider-claimed public OHLCV, NOT exchange-signed authenticity.
-- No retrospective insertion, no live orders, no source backfill.
create schema if not exists veto;

create table if not exists veto.research_h023_capture (
    experiment_key text not null
      default 'H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1'
      check(experiment_key='H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1'),
    venue text not null check(venue in ('OKX','COINBASE')),
    instrument text not null,
    bar_open_ts timestamptz not null,
    closing_price numeric(30,12) not null check(closing_price>0),
    volume_base numeric(30,12) not null check(volume_base>=0),
    provider_body_sha256 text not null
      check(provider_body_sha256 ~ '^[a-f0-9]{64}$'),
    provider_body_raw text not null
      check(length(provider_body_raw) between 5 and 350000),
    provider_row_json jsonb not null check(jsonb_typeof(provider_row_json)='object'),
    ingested_at timestamptz not null default clock_timestamp(),
    source_class text not null default 'EXTERNAL_PUBLIC_CANDLES_UNATTESTED'
      check(source_class='EXTERNAL_PUBLIC_CANDLES_UNATTESTED'),
    primary key (experiment_key,venue,bar_open_ts),
    check(
      (venue='OKX' and instrument='BTC-USDT') or
      (venue='COINBASE' and instrument='BTC-USD')
    ),
    check (
      bar_open_ts>='2026-10-11 00:00:00+00'::timestamptz and
      bar_open_ts<'2026-12-10 00:00:00+00'::timestamptz
    )
);
create index if not exists research_h023_recent_idx
on veto.research_h023_capture(venue,bar_open_ts desc);

create or replace function veto.research_h023_guard_insert()
returns trigger language plpgsql security invoker set search_path=''
as $$
declare
  true_now timestamptz:=clock_timestamp();
  target_epoch bigint;
  now_epoch bigint;
begin
  -- Database clock is authority for receipt, not supplied SQL parameters.
  -- A late API replay cannot be disguised as an on-time future capture.
  new.ingested_at=true_now;
  target_epoch=extract(epoch from new.bar_open_ts)::bigint;
  now_epoch=extract(epoch from true_now)::bigint;
  if target_epoch%3600<>0 then
    raise exception 'H023_BAR_NOT_UTC_HOURLY_GRID';
  end if;
  if now_epoch<target_epoch+3600+60 or
     now_epoch>target_epoch+3600+900 then
    raise exception 'H023_ONLY_CURRENTLY_COMPLETED_FRESH_HOURLY_CANDLES';
  end if;
  if encode(extensions.digest(
       convert_to(new.provider_body_raw,'UTF8'),'sha256'
     ),'hex')<>new.provider_body_sha256 then
    raise exception 'H023_PROVIDER_RESPONSE_BODY_HASH_MISMATCH';
  end if;
  if new.venue='OKX' and
    (new.provider_row_json->>'confirm')<>'1' then
    raise exception 'H023_OKX_CANDLE_NOT_CONFIRMED';
  end if;
  if new.provider_row_json->>'venue'<>new.venue or
     new.provider_row_json->>'instrument'<>new.instrument or
     new.provider_row_json->>'barOpenTs'<>to_char(new.bar_open_ts at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') or
     (new.provider_row_json->>'close')::numeric<>new.closing_price or
     (new.provider_row_json->>'volume')::numeric<>new.volume_base then
    raise exception 'H023_SOURCE_ROW_MISMATCH';
  end if;
  return new;
end;
$$;
drop trigger if exists research_h023_source_guard on veto.research_h023_capture;
create trigger research_h023_source_guard
before insert on veto.research_h023_capture
for each row execute function veto.research_h023_guard_insert();

create or replace function veto.research_h023_forbid_change()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'H023_APPEND_ONLY_SOURCE_NOT_MUTABLE';
end;
$$;
drop trigger if exists research_h023_append_only on veto.research_h023_capture;
create trigger research_h023_append_only
before update or delete on veto.research_h023_capture
for each row execute function veto.research_h023_forbid_change();

alter table veto.research_h023_capture enable row level security;
revoke all on veto.research_h023_capture from public,anon,authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname='veto_worker') then
    execute 'grant usage on schema veto to veto_worker';
    execute 'grant select,insert on veto.research_h023_capture to veto_worker';
    execute 'drop policy if exists h023_worker_source_access on veto.research_h023_capture';
    execute 'create policy h023_worker_source_access on veto.research_h023_capture for all to veto_worker using(true) with check(true)';
  end if;
end;
$$;

-- Public source status has no raw rows, values, identifying DB credentials
-- or user data. The experiment protocol is already public on /research/*.
create or replace function veto_forward_projection.research_h023_status()
returns jsonb language sql stable security definer set search_path=''
as $$
  with origins(venue,instrument) as (
    values ('OKX'::text,'BTC-USDT'::text),
           ('COINBASE'::text,'BTC-USD'::text)
  ), details as (
    select origins.venue,origins.instrument,
      (select count(*)::integer from veto.research_h023_capture c
        where c.venue=origins.venue) observations,
      (select max(c.bar_open_ts) from veto.research_h023_capture c
        where c.venue=origins.venue) last_bar_open,
      (select max(c.ingested_at) from veto.research_h023_capture c
        where c.venue=origins.venue) last_ingested_at
    from origins
  )
  select jsonb_build_object(
    'schemaVersion',1,
    'protocol','veto-h023-external-capture-v1',
    'experimentId','H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1',
    'sourceAuthority','PROVIDER_PUBLIC_API_UNATTESTED',
    'researchAuthority','NOT_VALIDATED',
    'liveTradingEnabled',false,
    'sourceClock',now(),
    'windowStart','2026-10-11T00:00:00Z',
    'windowEndExclusive','2026-12-10T00:00:00Z',
    'runStatus','OPT_IN_COLLECTION_NOT_CERTIFIED',
    'venues',jsonb_agg(jsonb_build_object(
      'venue',venue,'instrument',instrument,
      'observations',observations,
      'lastBarOpen',last_bar_open,
      'lastIngestedAt',last_ingested_at
    ) order by venue)
  ) from details;
$$;
revoke all on function veto_forward_projection.research_h023_status()
  from public,anon,authenticated;
grant execute on function veto_forward_projection.research_h023_status()
  to anon,authenticated;

create or replace function public.veto_research_h023_public_status()
returns jsonb language sql stable security invoker set search_path=''
as $$
  select veto_forward_projection.research_h023_status();
$$;
revoke all on function public.veto_research_h023_public_status()
  from public,anon,authenticated;
grant execute on function public.veto_research_h023_public_status()
  to anon,authenticated;
comment on table veto.research_h023_capture is
'Provider-reported hourly BTC future holdout, DB-timestamped 1-15 min after bar close, read-only to the web. Public data do not cryptographically attest venue authenticity.';
),
    provider_body_raw text not null check(length(provider_body_raw) between 5 and 350000),
    provider_row_json jsonb not null check(jsonb_typeof(provider_row_json)='object'),
    ingested_at timestamptz not null default clock_timestamp(),
    source_class text not null default 'EXTERNAL_PUBLIC_CANDLES_UNATTESTED'
      check(source_class='EXTERNAL_PUBLIC_CANDLES_UNATTESTED'),
    primary key (experiment_key,venue,bar_open_ts),
    check(
      (venue='OKX' and instrument='BTC-USDT') or
      (venue='COINBASE' and instrument='BTC-USD')
    ),
    check (
      bar_open_ts>='2026-10-11 00:00:00+00'::timestamptz and
      bar_open_ts<'2026-12-10 00:00:00+00'::timestamptz
    )
);
create index if not exists research_h023_recent_idx
on veto.research_h023_capture(venue,bar_open_ts desc);

create or replace function veto.research_h023_guard_insert()
returns trigger language plpgsql security invoker set search_path=''
as $$
declare
  true_now timestamptz:=clock_timestamp();
  target_epoch bigint;
  now_epoch bigint;
begin
  -- Database clock is authority for receipt, not supplied SQL parameters.
  -- A late API replay cannot be disguised as an on-time future capture.
  new.ingested_at=true_now;
  target_epoch=extract(epoch from new.bar_open_ts)::bigint;
  now_epoch=extract(epoch from true_now)::bigint;
  if target_epoch%3600<>0 then
    raise exception 'H023_BAR_NOT_UTC_HOURLY_GRID';
  end if;
  if now_epoch<target_epoch+3600+60 or
     now_epoch>target_epoch+3600+900 then
    raise exception 'H023_ONLY_CURRENTLY_COMPLETED_FRESH_HOURLY_CANDLES';
  end if;
  if new.venue='OKX' and
    (new.provider_row_json->>'confirm')<>'1' then
    raise exception 'H023_OKX_CANDLE_NOT_CONFIRMED';
  end if;
  if new.provider_row_json->>'venue'<>new.venue or
     new.provider_row_json->>'instrument'<>new.instrument or
     new.provider_row_json->>'barOpenTs'<>to_char(new.bar_open_ts at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') or
     (new.provider_row_json->>'close')::numeric<>new.closing_price or
     (new.provider_row_json->>'volume')::numeric<>new.volume_base then
    raise exception 'H023_SOURCE_ROW_MISMATCH';
  end if;
  return new;
end;
$$;
drop trigger if exists research_h023_source_guard on veto.research_h023_capture;
create trigger research_h023_source_guard
before insert on veto.research_h023_capture
for each row execute function veto.research_h023_guard_insert();

create or replace function veto.research_h023_forbid_change()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'H023_APPEND_ONLY_SOURCE_NOT_MUTABLE';
end;
$$;
drop trigger if exists research_h023_append_only on veto.research_h023_capture;
create trigger research_h023_append_only
before update or delete on veto.research_h023_capture
for each row execute function veto.research_h023_forbid_change();

alter table veto.research_h023_capture enable row level security;
revoke all on veto.research_h023_capture from public,anon,authenticated;
do $$
begin
  if exists(select 1 from pg_roles where rolname='veto_worker') then
    execute 'grant usage on schema veto to veto_worker';
    execute 'grant select,insert on veto.research_h023_capture to veto_worker';
    execute 'drop policy if exists h023_worker_source_access on veto.research_h023_capture';
    execute 'create policy h023_worker_source_access on veto.research_h023_capture for all to veto_worker using(true) with check(true)';
  end if;
end;
$$;

-- Public source status has no raw rows, values, identifying DB credentials
-- or user data. The experiment protocol is already public on /research/*.
create or replace function veto_forward_projection.research_h023_status()
returns jsonb language sql stable security definer set search_path=''
as $$
  with origins(venue,instrument) as (
    values ('OKX'::text,'BTC-USDT'::text),
           ('COINBASE'::text,'BTC-USD'::text)
  ), details as (
    select origins.venue,origins.instrument,
      (select count(*)::integer from veto.research_h023_capture c
        where c.venue=origins.venue) observations,
      (select max(c.bar_open_ts) from veto.research_h023_capture c
        where c.venue=origins.venue) last_bar_open,
      (select max(c.ingested_at) from veto.research_h023_capture c
        where c.venue=origins.venue) last_ingested_at
    from origins
  )
  select jsonb_build_object(
    'schemaVersion',1,
    'protocol','veto-h023-external-capture-v1',
    'experimentId','H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1',
    'sourceAuthority','PROVIDER_PUBLIC_API_UNATTESTED',
    'researchAuthority','NOT_VALIDATED',
    'liveTradingEnabled',false,
    'sourceClock',now(),
    'windowStart','2026-10-11T00:00:00Z',
    'windowEndExclusive','2026-12-10T00:00:00Z',
    'runStatus','OPT_IN_COLLECTION_NOT_CERTIFIED',
    'venues',jsonb_agg(jsonb_build_object(
      'venue',venue,'instrument',instrument,
      'observations',observations,
      'lastBarOpen',last_bar_open,
      'lastIngestedAt',last_ingested_at
    ) order by venue)
  ) from details;
$$;
revoke all on function veto_forward_projection.research_h023_status()
  from public,anon,authenticated;
grant execute on function veto_forward_projection.research_h023_status()
  to anon,authenticated;

create or replace function public.veto_research_h023_public_status()
returns jsonb language sql stable security invoker set search_path=''
as $$
  select veto_forward_projection.research_h023_status();
$$;
revoke all on function public.veto_research_h023_public_status()
  from public,anon,authenticated;
grant execute on function public.veto_research_h023_public_status()
  to anon,authenticated;
comment on table veto.research_h023_capture is
'Provider-reported hourly BTC future holdout, DB-timestamped 1-15 min after bar close, read-only to the web. Public data do not cryptographically attest venue authenticity.';
