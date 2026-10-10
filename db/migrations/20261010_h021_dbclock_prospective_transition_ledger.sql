-- Financial Frontier H021 / DB-clock prospective registration of public VETO state transitions.
-- This migration registers rules BEFORE eligible events and captures only NEW,
-- already-published source-ledger events. Does NOT record exchange quotes/fills.
-- Source remains publisher-provided (not independent exchange-attested).
-- No trading, paper-trading, fee, risk, role or authentication changes.
begin;
create schema if not exists veto;
create extension if not exists pg_cron;

create table if not exists public.veto_research_h021_protocol (
 protocol_id text primary key
    check (protocol_id='VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1'),
 registered_at timestamptz not null,
 first_eligible_created_at timestamptz not null,
 captured_source text not null default 'VETO_PUBLIC_LEDGER_UNATTESTED'
    check (captured_source='VETO_PUBLIC_LEDGER_UNATTESTED'),
 frozen_controls jsonb not null,
 independent_market_capture boolean not null default false check(independent_market_capture=false),
 external_source_attested boolean not null default false check(external_source_attested=false),
 validated_alpha boolean not null default false check(validated_alpha=false),
 trading_enabled boolean not null default false check(trading_enabled=false),
 check(first_eligible_created_at>=registered_at+interval '2 minutes')
);
create table if not exists public.veto_research_h021_events (
 proof_id uuid primary key,
 protocol_id text not null references public.veto_research_h021_protocol(protocol_id),
 proof_slug text not null unique check(proof_slug ~ '^[a-z0-9-]{5,120}$'),
 symbol text not null check(symbol in ('BTC','ETH','SOL')),
 direction text not null check(direction in ('WAIT_TO_VETO','VETO_TO_WAIT')),
 ledger_observed_at timestamptz not null,
 ledger_created_at timestamptz not null,
 captured_at timestamptz not null default clock_timestamp(),
 summary_code text not null check(summary_code ~ '^[A-Z0-9_]{2,120}$'),
 model_version text,
 ledger_fingerprint text not null check(ledger_fingerprint ~ '^[a-f0-9]{64}$'),
 receipt_type text not null default 'DB_CLOCK_NEW_PUBLIC_LEDGER_EVENT'
    check(receipt_type='DB_CLOCK_NEW_PUBLIC_LEDGER_EVENT'),
 external_market_capture boolean not null default false check(external_market_capture=false),
 validated_alpha boolean not null default false check(validated_alpha=false),
 trading_enabled boolean not null default false check(trading_enabled=false),
 check(ledger_observed_at<=ledger_created_at),
 check(ledger_created_at-ledger_observed_at<=interval '120 seconds'),
 check(captured_at>=ledger_created_at),
 check(captured_at-ledger_created_at<=interval '120 seconds')
);
create index if not exists veto_h021_events_recent on public.veto_research_h021_events
 (symbol,ledger_created_at desc);

create or replace function veto.h021_immutable_guard()
returns trigger language plpgsql security invoker set search_path='' as $h021$
begin
 raise exception 'H021_PROSPECTIVE_LEDGER_APPEND_ONLY';
end;
$h021$;
drop trigger if exists h021_protocol_immutable on public.veto_research_h021_protocol;
create trigger h021_protocol_immutable before update or delete on public.veto_research_h021_protocol
for each row execute function veto.h021_immutable_guard();
drop trigger if exists h021_event_immutable on public.veto_research_h021_events;
create trigger h021_event_immutable before update or delete on public.veto_research_h021_events
for each row execute function veto.h021_immutable_guard();

-- A caller cannot backdate the DB receipt, or insert a forged source entry:
-- even an insert from an elevated worker must match a public proof id/fingerprint.
create or replace function veto.h021_validate_receipt()
returns trigger language plpgsql security invoker set search_path='' as $receipt$
declare
 ts timestamptz:=clock_timestamp();
 earliest timestamptz;
 source_ok boolean;
begin
 new.captured_at=ts;
 select p.first_eligible_created_at into earliest
 from public.veto_research_h021_protocol p where p.protocol_id=new.protocol_id;
 if earliest is null or new.ledger_created_at<earliest or
    new.ledger_created_at>ts-interval '15 seconds' or
    ts-new.ledger_created_at>interval '120 seconds' then
   raise exception 'H021_NOT_A_FRESH_PROSPECTIVE_SOURCE_EVENT';
 end if;
 select exists(
   select 1 from public.veto_live_decision_history j
   where j.proof_id=new.proof_id and j.proof_slug=new.proof_slug
     and j.symbol=new.symbol and j.created_at=new.ledger_created_at
     and j.observed_at=new.ledger_observed_at
     and j.summary_code=new.summary_code
     and j.event_fingerprint=new.ledger_fingerprint
     and j.event_kind='DECISION_CHANGED'
     and (
       (new.direction='WAIT_TO_VETO' and j.previous_decision='WAIT' and j.decision='VETO')
       or
       (new.direction='VETO_TO_WAIT' and j.previous_decision='VETO' and j.decision='WAIT')
     )
 ) into source_ok;
 if not source_ok then raise exception 'H021_INVALID_PUBLIC_LEDGER_PROVENANCE';end if;
 return new;
end;
$receipt$;
drop trigger if exists h021_event_receipt_guard on public.veto_research_h021_events;
create trigger h021_event_receipt_guard before insert on public.veto_research_h021_events
for each row execute function veto.h021_validate_receipt();

-- Public can READ only; cron/DB owner alone may capture. Both tables RLS.
alter table public.veto_research_h021_protocol enable row level security;
alter table public.veto_research_h021_events enable row level security;
drop policy if exists h021_protocol_public_read on public.veto_research_h021_protocol;
drop policy if exists h021_events_public_read on public.veto_research_h021_events;
create policy h021_protocol_public_read on public.veto_research_h021_protocol
 for select to anon,authenticated using (true);
create policy h021_events_public_read on public.veto_research_h021_events
 for select to anon,authenticated using (true);
revoke all on public.veto_research_h021_protocol from public,anon,authenticated;
revoke all on public.veto_research_h021_events from public,anon,authenticated;
grant select on public.veto_research_h021_protocol to anon,authenticated;
grant select on public.veto_research_h021_events to anon,authenticated;

-- Atomic registration: this fixes future eligibility before any observer job
-- is scheduled. Initial empty/zero events is a scientifically true state.
do $register$
declare t timestamptz:=clock_timestamp();
begin
 insert into public.veto_research_h021_protocol
 (protocol_id,registered_at,first_eligible_created_at,frozen_controls)
 values (
 'VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1',
 t,t+interval '2 minutes',
 '{"event_source":"public.veto_live_decision_history","event_kind":"DECISION_CHANGED","universe":["BTC","ETH","SOL"],"directions":["WAIT_TO_VETO","VETO_TO_WAIT"],"min_age_before_db_receipt_seconds":15,"max_db_receipt_lag_seconds":120,"max_observation_to_publication_seconds":120,"first_eligible_delay_seconds":120,"capture":"ALL_MATCHING_NEW_EVENTS_NOT_SAMPLED","buyer_auth":"NONE","market_prices_at_registration":"NOT_CAPTURED","external_market_capture":false,"source_attested":false,"statistically_validated":false,"live_trading_enabled":false,"paper_trading_enabled":false}'::jsonb
 ) on conflict (protocol_id) do nothing;
end;
$register$;

create or replace function veto.h021_capture_recent_transitions()
returns integer language plpgsql security invoker set search_path='' as $capture$
declare t timestamptz:=clock_timestamp();earliest timestamptz;captured integer:=0;
begin
 select p.first_eligible_created_at into earliest
 from public.veto_research_h021_protocol p
 where p.protocol_id='VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1';
 if earliest is null or t<earliest+interval '15 seconds' then return 0;end if;
 if not pg_catalog.pg_try_advisory_xact_lock(20261010,21) then return 0;end if;
 insert into public.veto_research_h021_events
 (proof_id,protocol_id,proof_slug,symbol,direction,ledger_observed_at,
  ledger_created_at,summary_code,model_version,ledger_fingerprint)
 select j.proof_id,
 'VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1',
 j.proof_slug,j.symbol,
 case when j.previous_decision='WAIT' then 'WAIT_TO_VETO'
      else 'VETO_TO_WAIT' end,
 j.observed_at,j.created_at,j.summary_code,j.model_version,j.event_fingerprint
 from public.veto_live_decision_history j
 where j.symbol in ('BTC','ETH','SOL') and j.event_kind='DECISION_CHANGED'
   and ((j.previous_decision='WAIT' and j.decision='VETO')
     or (j.previous_decision='VETO' and j.decision='WAIT'))
   and j.created_at>=earliest
   and j.created_at>=t-interval '115 seconds'
   and j.created_at<=t-interval '15 seconds'
   and j.observed_at<=j.created_at
   and j.created_at-j.observed_at<=interval '120 seconds'
   and j.event_fingerprint~'^[a-f0-9]{64}$'
 order by j.created_at asc limit 120
 on conflict (proof_id) do nothing;
 get diagnostics captured=row_count;
 return captured;
end;
$capture$;
revoke all on function veto.h021_capture_recent_transitions() from public,anon,authenticated;

-- Use existing pg_cron service, one bounded read per minute.
select cron.schedule('veto-h021-prospective-event-capture','* * * * *',
 $$select veto.h021_capture_recent_transitions();$$);
commit;
