-- VETO ENTRY FORENSICS + FIRST FROZEN SHADOW WATCH EXPERIMENT
-- Actual production gate remains untouched. This is not an entry signal.
-- Snapshot each direction from real canonical admission, safety and market-state
-- read models. Freeze a weaker diagnostic WATCH (not ENTRY) before future data.
create table if not exists public.veto_entry_gate_audit (
 id uuid primary key default gen_random_uuid(),
 captured_at timestamptz not null default clock_timestamp(),
 protocol text not null default 'veto-entry-gate-audit-v1',
 shadow_protocol text not null default 'veto-shadow-watch-preregistered-v1',
 symbol text not null,
 direction text not null check(direction in ('long','short')),
 source_event_at timestamptz not null,
 source_expires_at timestamptz not null,
 champion_action text not null check(champion_action in ('ENTER_LONG','ENTER_SHORT','WAIT','VETO')),
 score numeric not null,
 coverage numeric not null,
 net_edge_bps numeric,
 gross_required_edge_bps numeric not null,
 hard_vetoes text[] not null,
 review_reasons text[] not null,
 market_state text,
 safety_verdict text,
 safety_event_at timestamptz,
 gate_reason text not null,
 source_current boolean not null,
 -- Frozen, research-only lower-level screen, NOT trade admission or market alpha.
 shadow_watch boolean not null,
 baseline_request_id bigint references public.veto_discovery_sr_requests(request_id),
 baseline_received_at timestamptz,
 baseline_price numeric,
 target_at timestamptz,
 research_only boolean not null default true check(research_only),
 unique(symbol,direction,source_event_at)
);
create index if not exists veto_entry_gate_audit_time on public.veto_entry_gate_audit(captured_at desc);
create index if not exists veto_entry_gate_audit_shadow_due on public.veto_entry_gate_audit(target_at)
 where shadow_watch=true;
alter table public.veto_entry_gate_audit enable row level security;
revoke all on public.veto_entry_gate_audit from public,anon,authenticated;
grant select on public.veto_entry_gate_audit to anon,authenticated;
create policy "public readonly gate forensics" on public.veto_entry_gate_audit for select
 to anon,authenticated using(true);
create trigger veto_entry_gate_audit_immutable before update or delete
 on public.veto_entry_gate_audit for each row
 execute function public.veto_discovery_sr_immutable();

create table if not exists public.veto_entry_shadow_outcomes (
 case_id uuid primary key references public.veto_entry_gate_audit(id),
 protocol text not null default 'veto-shadow-watch-preregistered-v1',
 settled_at timestamptz not null default clock_timestamp(),
 status text not null check(status in ('OBSERVED','MISSING_FUTURE_QUOTE')),
 future_request_id bigint references public.veto_discovery_sr_requests(request_id),
 future_received_at timestamptz,
 future_price numeric,
 directional_move_bps double precision,
 research_only boolean not null default true check(research_only),
 constraint veto_entry_shadow_outcome_truth check (
   (status='MISSING_FUTURE_QUOTE' and future_request_id is null
     and future_received_at is null and future_price is null and directional_move_bps is null)
   or
   (status='OBSERVED' and future_request_id is not null
     and future_received_at is not null and future_price>0
     and directional_move_bps is not null)
 )
);
alter table public.veto_entry_shadow_outcomes enable row level security;
revoke all on public.veto_entry_shadow_outcomes from public,anon,authenticated;
grant select on public.veto_entry_shadow_outcomes to anon,authenticated;
create policy "public readonly shadow outcomes" on public.veto_entry_shadow_outcomes for select
 to anon,authenticated using(true);
create trigger veto_entry_shadow_outcome_immutable before update or delete
 on public.veto_entry_shadow_outcomes for each row
 execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_entry_capture_gates()
returns integer language plpgsql security definer set search_path=''
as $$
declare rows_written integer:=0;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(4761292031) then return 0; end if;
 with fresh as (
   select a.*,m.market_state,m.event_ts as state_at,
     s.verdict as safety_verdict,s.event_ts as safety_at,
     (a.event_ts between clock_timestamp()-interval '65 seconds'
         and clock_timestamp()+interval '1 second'
      and a.expires_at>clock_timestamp()
      and m.event_ts between clock_timestamp()-interval '65 seconds'
         and clock_timestamp()+interval '1 second'
      and s.event_ts between clock_timestamp()-interval '65 seconds'
         and clock_timestamp()+interval '1 second') as all_current
   from public.veto_trade_admission_latest a
   left join public.veto_market_state_latest m on m.symbol=a.symbol
   left join public.veto_market_safety_latest s on s.symbol=a.symbol
   where a.direction in ('long','short')
     and a.symbol=any(array['BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','SUI','AAVE'])
 ), screened as (
   select f.*,
     case
       when not f.all_current then 'STALE_SOURCE'
       when cardinality(f.hard_vetoes)>0 then 'HARD_RISK_VETO'
       when f.net_edge_bps is null then 'FORECAST_UNOBSERVED'
       when f.evidence_coverage<80 then 'INCOMPLETE_EVIDENCE'
       when 'EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE'=any(f.review_reasons)
         then 'ECONOMIC_HURDLE'
       when f.score<64 then 'SCORE_BELOW_ADMISSION'
       when f.market_state<>'READY' then 'MARKET_NOT_READY'
       when f.safety_verdict in ('HIGH_RISK','VETO') then 'SAFETY_VETO'
       when f.action in ('ENTER_LONG','ENTER_SHORT') then 'CHAMPION_ENTRY'
       else 'OTHER_POLICY_GATE'
     end as gate_reason,
     -- v1 shadow watch only: 50-point score, positive observed net edge,
     -- minimum 80% coverage, no hard veto, fresh evidence. NO permission.
     (f.all_current and f.score>=50 and f.evidence_coverage>=80
       and f.net_edge_bps>0 and cardinality(f.hard_vetoes)=0
       and f.safety_verdict not in ('HIGH_RISK','VETO')) as would_watch
   from fresh f
 ), baselined as (
   select sc.*,b.request_id as hl_request_id,b.observed_at as hl_received_at,
      b.price as hl_price
   from screened sc
   left join lateral(
     select t.request_id,t.observed_at,t.price
     from public.veto_discovery_sr_ticks t
     where t.symbol=sc.symbol and t.observed_at<=clock_timestamp()
       and t.observed_at>=clock_timestamp()-interval '90 seconds'
     order by t.observed_at desc,t.request_id desc limit 1
   ) b on true
 )
 insert into public.veto_entry_gate_audit(
    captured_at,symbol,direction,source_event_at,source_expires_at,
    champion_action,score,coverage,net_edge_bps,gross_required_edge_bps,
    hard_vetoes,review_reasons,market_state,safety_verdict,safety_event_at,
    gate_reason,source_current,shadow_watch,baseline_request_id,
    baseline_received_at,baseline_price,target_at
 )
 select clock_timestamp(),symbol,direction,event_ts,expires_at,
    action,score,evidence_coverage,net_edge_bps,required_edge_bps,
    hard_vetoes,review_reasons,market_state,safety_verdict,safety_at,
    gate_reason,all_current,
    coalesce(would_watch,false) and hl_price>0,
    case when would_watch then hl_request_id end,
    case when would_watch then hl_received_at end,
    case when would_watch then hl_price end,
    case when would_watch and hl_price>0 then clock_timestamp()+interval '15 minutes' end
 from baselined
 where event_ts is not null and expires_at is not null
 on conflict(symbol,direction,source_event_at) do nothing;
 get diagnostics rows_written=row_count;
 return rows_written;
end $$;
revoke all on function public.veto_entry_capture_gates() from public,anon,authenticated;

create or replace function public.veto_entry_settle_shadow()
returns integer language plpgsql security definer set search_path=''
as $$
declare rows_written integer:=0;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(4761292032) then return 0; end if;
 with due as (
    select c.id,c.symbol,c.direction,c.baseline_request_id,
       c.baseline_price,c.target_at,
       f.request_id as next_id,f.observed_at as next_at,f.price as next_price
    from public.veto_entry_gate_audit c
    left join lateral (
      select t.request_id,t.observed_at,t.price
      from public.veto_discovery_sr_ticks t
      where t.symbol=c.symbol and t.request_id>c.baseline_request_id
       and t.observed_at>=c.target_at
       and t.observed_at<=c.target_at+interval '2 minutes'
      order by t.observed_at asc,t.request_id asc limit 1
    ) f on true
    where c.shadow_watch and c.baseline_price>0
      and c.target_at<=clock_timestamp()
      and not exists(select 1 from public.veto_entry_shadow_outcomes o where o.case_id=c.id)
    order by c.target_at asc,c.id limit 400
 )
 insert into public.veto_entry_shadow_outcomes(
   case_id,status,future_request_id,future_received_at,future_price,directional_move_bps
 )
 select id,
   case when next_id is null then 'MISSING_FUTURE_QUOTE' else 'OBSERVED' end,
   next_id,next_at,next_price,
   case when next_price is not null then
     (case when direction='long' then 1.0 else -1.0 end)
      *10000.0*(next_price::double precision/baseline_price::double precision-1)
     else null end
 from due where next_id is not null or clock_timestamp()>target_at+interval '2 minutes'
 on conflict(case_id) do nothing;
 get diagnostics rows_written=row_count;
 return rows_written;
end $$;
revoke all on function public.veto_entry_settle_shadow() from public,anon,authenticated;
select cron.schedule('veto-entry-gate-snapshot-5min','*/5 * * * *',
 'select public.veto_entry_capture_gates()');
select cron.schedule('veto-entry-shadow-settle-minute','* * * * *',
 'select public.veto_entry_settle_shadow()');
