-- VETO MR-05 / native DB-clock prospective observation.
-- Independent from the broken GitHub Actions runner control plane.
-- This protocol is fixed BEFORE any eligible full UTC-hour observation.
-- Raw entered_at is VETO worker-reported, NOT signed exchange receipt.
-- No live trading or paper authorization.
begin;

create extension if not exists pg_cron;

create table if not exists public.veto_research_mr05_protocol (
  protocol_id text primary key check (protocol_id='VETO-MR05-WAIT-SYNCHRONY-UTC-1H-V1'),
  registered_at timestamptz not null,
  first_window_start timestamptz not null,
  source_class text not null default 'VETO_WORKER_JOURNAL_UNATTESTED'
    check (source_class='VETO_WORKER_JOURNAL_UNATTESTED'),
  preregistration_class text not null default 'SERVER_DB_CLOCK_FROZEN_PROTOCOL'
    check (preregistration_class='SERVER_DB_CLOCK_FROZEN_PROTOCOL'),
  frozen_controls jsonb not null,
  independently_replicated boolean not null default false check (independently_replicated=false),
  statistically_validated boolean not null default false check (statistically_validated=false),
  trading_enabled boolean not null default false check (trading_enabled=false),
  check(first_window_start>registered_at and date_part('minute',first_window_start)=0
        and date_part('second',first_window_start)=0)
);

create table if not exists public.veto_research_mr05_hourly (
  protocol_id text not null references public.veto_research_mr05_protocol(protocol_id),
  window_start timestamptz not null,
  window_end timestamptz not null,
  captured_at timestamptz not null,
  source_status text not null check(source_status in ('OBSERVED_UNATTESTED','SOURCE_INCOMPLETE')),
  observed_sources jsonb not null check(jsonb_typeof(observed_sources)='object'),
  source_signed boolean not null default false check(source_signed=false),
  statistically_validated boolean not null default false check(statistically_validated=false),
  trading_enabled boolean not null default false check(trading_enabled=false),
  primary key(protocol_id,window_start),
  check(window_end=window_start+interval '1 hour'),
  check(captured_at>=window_end and captured_at<=window_end+interval '30 minutes')
);
create index if not exists veto_mr05_hourly_start_desc
on public.veto_research_mr05_hourly(window_start desc);

-- Neither table supports retroactive modification, even by its DB owner
-- unless a privileged operator intentionally removes this trigger.
create or replace function veto.mr05_forbid_change()
returns trigger language plpgsql set search_path='' as $mr05$
begin
  raise exception 'MR05_APPEND_ONLY_PROTOCOL_AND_OBSERVATIONS';
end;
$mr05$;
drop trigger if exists mr05_protocol_immutable on public.veto_research_mr05_protocol;
create trigger mr05_protocol_immutable before update or delete
on public.veto_research_mr05_protocol for each row
execute function veto.mr05_forbid_change();
drop trigger if exists mr05_snapshot_immutable on public.veto_research_mr05_hourly;
create trigger mr05_snapshot_immutable before update or delete
on public.veto_research_mr05_hourly for each row
execute function veto.mr05_forbid_change();

alter table public.veto_research_mr05_protocol enable row level security;
alter table public.veto_research_mr05_hourly enable row level security;
drop policy if exists mr05_protocol_public_select on public.veto_research_mr05_protocol;
drop policy if exists mr05_hours_public_select on public.veto_research_mr05_hourly;
create policy mr05_protocol_public_select on public.veto_research_mr05_protocol
  for select to anon,authenticated using(true);
create policy mr05_hours_public_select on public.veto_research_mr05_hourly
  for select to anon,authenticated using(true);
revoke all on public.veto_research_mr05_protocol from public,anon,authenticated;
revoke all on public.veto_research_mr05_hourly from public,anon,authenticated;
grant select on public.veto_research_mr05_protocol to anon,authenticated;
grant select on public.veto_research_mr05_hourly to anon,authenticated;

-- DB-clock freezes the entire fixed 3-pair, 12-shift family. Never select a
-- retrospective MR-04 winner and then mislabel it as preregistered.
do $registration$
declare t timestamptz:=clock_timestamp();
begin
  insert into public.veto_research_mr05_protocol
  (protocol_id,registered_at,first_window_start,frozen_controls)
  values(
    'VETO-MR05-WAIT-SYNCHRONY-UTC-1H-V1',
    t,date_trunc('hour',t)+interval '1 hour',
    '{"source":"public.veto_market_state_history","source_class":"VETO_WORKER_JOURNAL_UNATTESTED","universe":["BTC","ETH","SOL"],"pairs":["BTC-ETH","BTC-SOL","ETH-SOL"],"target":"WAIT_STATE_ARRIVAL_WITH_PREVIOUS_NOT_WAIT","window_minutes":60,"minute_rule":"ONE_OR_MORE_WAIT_ARRIVALS_EQUALS_ONE","phase_shift_minutes":[3,5,7,9,11,13,17,19,23,29,37,43],"minimum_wait_minutes_per_asset":5,"minimum_state_entries_per_asset":20,"freshness_at_window_end_seconds":180,"selection":"NONE_ALL_THREE_PRECOMMITTED","multiplicity":"UNCORRECTED_DESCRIPTIVE_ONLY","source_attestation":"NOT_INDEPENDENTLY_VERIFIED","statistically_validated":false,"paper_authorized":false,"live_trading_enabled":false}'::jsonb
  ) on conflict(protocol_id) do nothing;
end;
$registration$;

-- Only the DB owner/cron role can execute the worker (no public RPC). This
-- is a bounded hourly read: 3 fixed symbols, one complete UTC hour.
create or replace function veto.mr05_capture_finished_hour()
returns integer
language plpgsql security invoker
set search_path=''
as $worker$
declare
  t timestamptz:=clock_timestamp();
  finish timestamptz:=date_trunc('hour',t);
  start_at timestamptz:=date_trunc('hour',t)-interval '1 hour';
  first_start timestamptz;
  latest_sources jsonb;
  rollup_status text;
  new_rows integer:=0;
begin
  if t < finish+interval '2 minutes' or t > finish+interval '30 minutes' then
    return 0;
  end if;
  select p.first_window_start into first_start
  from public.veto_research_mr05_protocol p
  where p.protocol_id='VETO-MR05-WAIT-SYNCHRONY-UTC-1H-V1';
  if first_start is null or start_at<first_start then return 0; end if;
  if not pg_catalog.pg_try_advisory_xact_lock(20261010,5) then return 0; end if;

  with assets(symbol) as (
    values('BTC'::text),('ETH'::text),('SOL'::text)
  ),
  counts as (
    select a.symbol, count(h.id)::integer as n, max(h.entered_at) as latest
    from assets a
    left join public.veto_market_state_history h
      on h.symbol=a.symbol and h.entered_at>=start_at and h.entered_at<finish
    group by a.symbol
  ),
  wait_presence as (
    select h.symbol, floor(extract(epoch from (h.entered_at-start_at))/60)::integer as bucket
    from public.veto_market_state_history h
    where h.symbol in ('BTC','ETH','SOL')
      and h.entered_at>=start_at and h.entered_at<finish
      and h.market_state='WAIT' and h.previous_state is distinct from 'WAIT'
    group by h.symbol,floor(extract(epoch from (h.entered_at-start_at))/60)::integer
  ),
  grid as (
    select a.symbol,c.n,c.latest,
      array_agg(case when w.bucket is null then 0 else 1 end order by slot.minute)::integer[] as bits,
      count(w.bucket)::integer as wait_minutes
    from assets a
    join counts c using(symbol)
    cross join lateral generate_series(0,59) as slot(minute)
    left join wait_presence w on w.symbol=a.symbol and w.bucket=slot.minute
    group by a.symbol,c.n,c.latest
  ),
  payload as (
    select jsonb_object_agg(symbol,jsonb_build_object(
      'minuteBits',to_jsonb(bits),
      'sourceRows',n,
      'waitEntryMinutes',wait_minutes,
      'sourceLastAt',latest,
      'status',
       case when n<20 then 'LOW_SAMPLE'
            when latest is null or latest<finish-interval '180 seconds' then 'SOURCE_STALE'
            when wait_minutes<5 then 'LOW_WAIT_EVENTS'
            else 'OBSERVED_UNATTESTED' end
    )) as sources,
    bool_and(n>=20 and latest is not null
      and latest>=finish-interval '180 seconds'
      and wait_minutes>=5) as complete
    from grid
  )
  select sources,case when complete then 'OBSERVED_UNATTESTED' else 'SOURCE_INCOMPLETE' end
  into latest_sources,rollup_status
  from payload;

  insert into public.veto_research_mr05_hourly(
    protocol_id,window_start,window_end,captured_at,
    source_status,observed_sources,source_signed,statistically_validated,trading_enabled
  ) values(
    'VETO-MR05-WAIT-SYNCHRONY-UTC-1H-V1',start_at,finish,t,
    rollup_status,latest_sources,false,false,false
  ) on conflict(protocol_id,window_start) do nothing;
  get diagnostics new_rows=row_count;
  return new_rows;
end;
$worker$;
revoke all on function veto.mr05_capture_finished_hour() from public,anon,authenticated;

-- pg_cron executes as the DB owner (or specifically configured job owner);
-- a read-only public viewer has NO permission to insert/call this worker.
select cron.schedule(
  'veto-mr05-prospective-hourly',
  '5 * * * *',
  'select veto.mr05_capture_finished_hour()'
);

commit;

-- Verification after deployment:
-- SELECT protocol_id,registered_at,first_window_start FROM public.veto_research_mr05_protocol;
-- SELECT jobid,jobname,schedule,active FROM cron.job WHERE jobname='veto-mr05-prospective-hourly';
-- SELECT veto.mr05_capture_finished_hour(); -- must be 0 before first full eligible hour
