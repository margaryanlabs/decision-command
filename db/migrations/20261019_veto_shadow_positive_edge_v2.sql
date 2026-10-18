-- VETO SHADOW WATCH V2: pre-registered, prospective, NON-TRADING
-- Data definition and admission authority are intentionally unchanged.
-- 64-point champion gate stays intact. This model tests whether low-score,
-- positive-net-edge *observations* contain forward directional information.
create table if not exists public.veto_entry_shadow_v2_cases (
 audit_id uuid primary key references public.veto_entry_gate_audit(id),
 protocol text not null default 'veto-low-score-positive-edge-shadow-v2'
   check(protocol='veto-low-score-positive-edge-shadow-v2'),
 enrolled_at timestamptz not null default clock_timestamp(),
 symbol text not null,
 direction text not null check(direction in ('long','short')),
 frozen_score numeric not null check(frozen_score>=40 and frozen_score<64),
 frozen_net_edge_bps numeric not null check(frozen_net_edge_bps>0),
 frozen_coverage numeric not null check(frozen_coverage>=80),
 frozen_required_edge_bps numeric not null,
 champion_action text not null check(champion_action='WAIT'),
 baseline_request_id bigint not null references public.veto_discovery_sr_requests(request_id),
 baseline_at timestamptz not null,
 baseline_price numeric not null check(baseline_price>0),
 target_at timestamptz not null,
 research_only boolean not null default true check(research_only),
 check(target_at>enrolled_at),
 check(baseline_at<=enrolled_at)
);
create index if not exists veto_entry_shadow_v2_due
 on public.veto_entry_shadow_v2_cases(target_at);
create index if not exists veto_entry_shadow_v2_cooldown
 on public.veto_entry_shadow_v2_cases(symbol,direction,enrolled_at desc);
alter table public.veto_entry_shadow_v2_cases enable row level security;
revoke all on public.veto_entry_shadow_v2_cases from public,anon,authenticated;
grant select on public.veto_entry_shadow_v2_cases to anon,authenticated;
create policy "anonymous research shadow v2 read" on public.veto_entry_shadow_v2_cases
 for select to anon,authenticated using(true);
create trigger veto_entry_shadow_v2_case_immutable before update or delete
 on public.veto_entry_shadow_v2_cases for each row
 execute function public.veto_discovery_sr_immutable();

create table if not exists public.veto_entry_shadow_v2_outcomes (
 audit_id uuid primary key references public.veto_entry_shadow_v2_cases(audit_id),
 protocol text not null default 'veto-low-score-positive-edge-shadow-v2'
   check(protocol='veto-low-score-positive-edge-shadow-v2'),
 assessed_at timestamptz not null default clock_timestamp(),
 status text not null check(status in ('FUTURE_PRICE_OBSERVED','MISSING_FUTURE_PRICE')),
 future_request_id bigint references public.veto_discovery_sr_requests(request_id),
 future_at timestamptz,
 future_price numeric,
 raw_directional_move_bps double precision,
 research_only boolean not null default true check(research_only),
 check(
 (status='MISSING_FUTURE_PRICE' and future_request_id is null
  and future_at is null and future_price is null and raw_directional_move_bps is null)
 or
 (status='FUTURE_PRICE_OBSERVED' and future_request_id is not null
  and future_at is not null and future_price>0 and raw_directional_move_bps is not null)
 )
);
alter table public.veto_entry_shadow_v2_outcomes enable row level security;
revoke all on public.veto_entry_shadow_v2_outcomes from public,anon,authenticated;
grant select on public.veto_entry_shadow_v2_outcomes to anon,authenticated;
create policy "anonymous research shadow v2 outcome read" on public.veto_entry_shadow_v2_outcomes
 for select to anon,authenticated using(true);
create trigger veto_entry_shadow_v2_outcome_immutable before update or delete
 on public.veto_entry_shadow_v2_outcomes for each row
 execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_entry_shadow_v2_enroll()
returns integer language plpgsql security definer set search_path=''
as $$
declare written integer:=0;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(4761292033) then return 0; end if;
 with eligible as (
   select a.*,
     tick.request_id as price_request,
     tick.observed_at as price_at,
     tick.price as initial_price
   from public.veto_entry_gate_audit a
   join lateral (
      select t.request_id,t.observed_at,t.price
      from public.veto_discovery_sr_ticks t
      where t.symbol=a.symbol and t.price>0
        and t.observed_at<=clock_timestamp()
        and t.observed_at>=clock_timestamp()-interval '90 seconds'
      order by t.observed_at desc,t.request_id desc limit 1
   ) tick on true
   where a.captured_at between clock_timestamp()-interval '60 seconds' and clock_timestamp()
      and a.source_current and a.source_expires_at>clock_timestamp()
      and a.champion_action='WAIT'
      and a.score>=40 and a.score<64
      and a.coverage>=80 and a.net_edge_bps>0
      and pg_catalog.cardinality(a.hard_vetoes)=0
      and a.safety_verdict in ('CLEAN','CAUTION')
      and a.market_state not in ('VETO','NO_DATA')
      and not exists(
       select 1 from public.veto_entry_shadow_v2_cases old
       where old.symbol=a.symbol and old.direction=a.direction
         and old.enrolled_at>clock_timestamp()-interval '30 minutes'
      )
 )
 insert into public.veto_entry_shadow_v2_cases (
 audit_id,symbol,direction,frozen_score,frozen_net_edge_bps,
 frozen_coverage,frozen_required_edge_bps,champion_action,
 baseline_request_id,baseline_at,baseline_price,target_at
 )
 select id,symbol,direction,score,net_edge_bps,coverage,
   gross_required_edge_bps,champion_action,
   price_request,price_at,initial_price,clock_timestamp()+interval '15 minutes'
 from eligible
 on conflict(audit_id) do nothing;
 get diagnostics written=row_count;
 return written;
end $$;
revoke all on function public.veto_entry_shadow_v2_enroll() from public,anon,authenticated;

create or replace function public.veto_entry_capture_and_shadow()
returns integer language plpgsql security definer set search_path=''
as $$
declare captured integer;
begin
 captured:=public.veto_entry_capture_gates();
 perform public.veto_entry_shadow_v2_enroll();
 return captured;
end $$;
revoke all on function public.veto_entry_capture_and_shadow() from public,anon,authenticated;
-- Update the existing five-minute scheduler in place: capture and freeze
-- happen in ONE transaction, not in competing cron tasks.
select cron.schedule('veto-entry-gate-snapshot-5min','*/5 * * * *',
 'select public.veto_entry_capture_and_shadow()');

create or replace function public.veto_entry_shadow_v2_settle()
returns integer language plpgsql security definer set search_path=''
as $$
declare written integer:=0;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(4761292034) then return 0; end if;
 with due as (
  select c.audit_id,c.symbol,c.direction,c.baseline_price,c.baseline_request_id,
    c.target_at,tick.request_id as follow_request_id,tick.observed_at as follow_at,
    tick.price as follow_price
  from public.veto_entry_shadow_v2_cases c
  left join lateral (
    select t.request_id,t.observed_at,t.price
    from public.veto_discovery_sr_ticks t
    where t.symbol=c.symbol
       and t.request_id>c.baseline_request_id
       and t.observed_at>=c.target_at
       and t.observed_at<=c.target_at+interval '2 minutes'
       and t.price>0
    order by t.observed_at asc,t.request_id asc limit 1
  ) tick on true
  where c.target_at<=clock_timestamp()
    and not exists(
      select 1 from public.veto_entry_shadow_v2_outcomes o
      where o.audit_id=c.audit_id
    )
  order by c.target_at asc,c.audit_id limit 250
 )
 insert into public.veto_entry_shadow_v2_outcomes (
  audit_id,status,future_request_id,future_at,future_price,raw_directional_move_bps
 )
 select audit_id,
  case when follow_request_id is null then 'MISSING_FUTURE_PRICE' else 'FUTURE_PRICE_OBSERVED' end,
  follow_request_id,follow_at,follow_price,
  case when follow_price>0 then
      (case when direction='long' then 1.0 else -1.0 end)
       *10000.0*(follow_price::double precision/baseline_price::double precision-1.0)
      else null end
 from due
 where follow_request_id is not null or clock_timestamp()>target_at+interval '2 minutes'
 on conflict(audit_id) do nothing;
 get diagnostics written=row_count;
 return written;
end $$;
revoke all on function public.veto_entry_shadow_v2_settle() from public,anon,authenticated;
select cron.schedule('veto-entry-shadow-v2-settle-minute','* * * * *',
 'select public.veto_entry_shadow_v2_settle()');

create or replace view public.veto_entry_shadow_v2_summary
with (security_invoker=true)
as
select
 c.protocol,
 count(*)::integer as preregistered,
 count(*) filter(where o.status='FUTURE_PRICE_OBSERVED')::integer as future_observed,
 count(*) filter(where o.status='MISSING_FUTURE_PRICE')::integer as future_missing,
 count(*) filter(where o.audit_id is null)::integer as pending,
 count(distinct date_trunc('week',c.enrolled_at at time zone 'UTC'))
   filter(where o.status='FUTURE_PRICE_OBSERVED')::integer as observed_utc_weeks,
 -- The observed move is descriptive; never a profit claim.
 avg(o.raw_directional_move_bps) filter(where o.status='FUTURE_PRICE_OBSERVED')
   as mean_raw_directional_bps,
 percentile_cont(0.5) within group (order by o.raw_directional_move_bps)
   filter(where o.status='FUTURE_PRICE_OBSERVED')
   as median_raw_directional_bps,
 false as independently_validated,
 false as trading_authorized
from public.veto_entry_shadow_v2_cases c
left join public.veto_entry_shadow_v2_outcomes o on o.audit_id=c.audit_id
group by c.protocol;
revoke all on public.veto_entry_shadow_v2_summary from public,anon,authenticated;
grant select on public.veto_entry_shadow_v2_summary to anon,authenticated;
