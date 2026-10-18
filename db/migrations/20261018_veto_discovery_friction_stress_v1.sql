-- VETO prospective friction research, v1. Price-only stress scenarios.
-- Frozen assumptions are 10/25/50 basis points of TOTAL round-trip friction.
-- This is NOT actual fees, spreads, slippage, funding or executable strategy P&L.
-- Strictly directional hypotheses only. ABSOLUTE price-move observations do
-- not imply a long/short order and MUST NOT be presented as costed trades.
-- Calendar week partitions are descriptive cohorts, NOT blinded holdouts.

create table if not exists public.veto_discovery_sr_friction_stress (
 hypothesis_id uuid not null references public.veto_discovery_sr_hypotheses(id),
 outcome_id uuid not null references public.veto_discovery_sr_outcomes(id),
 protocol text not null default 'veto-prospective-friction-v1'
    check (protocol='veto-prospective-friction-v1'),
 friction_bps integer not null check (friction_bps in (10,25,50)),
 gross_directional_move_pct double precision not null,
 after_assumed_friction_pct double precision not null,
 status text not null check(status in ('ABOVE_ZERO','NOT_ABOVE_ZERO')),
 cohort text not null check(cohort in ('EXPLORATION_WEEK','VALIDATION_WEEK')),
 registered_at timestamptz not null,
 assessed_at timestamptz not null default clock_timestamp(),
 price_observation_only boolean not null default true check(price_observation_only=true),
 primary key (hypothesis_id,friction_bps),
 constraint veto_discovery_sr_friction_math check (
   abs((gross_directional_move_pct - friction_bps::double precision/100.0)
     - after_assumed_friction_pct)<0.0000001
 ),
 constraint veto_discovery_sr_friction_label check(
   (status='ABOVE_ZERO' and after_assumed_friction_pct>0)
   or (status='NOT_ABOVE_ZERO' and after_assumed_friction_pct<=0)
 )
);
create index if not exists veto_discovery_sr_friction_assessed
  on public.veto_discovery_sr_friction_stress(assessed_at desc);

alter table public.veto_discovery_sr_friction_stress enable row level security;
revoke all on public.veto_discovery_sr_friction_stress from public,anon,authenticated;
grant select on public.veto_discovery_sr_friction_stress to anon,authenticated;
create policy "public read only friction research"
  on public.veto_discovery_sr_friction_stress for select to anon,authenticated using (true);
create trigger veto_discovery_sr_friction_stress_immutable
  before update or delete on public.veto_discovery_sr_friction_stress
  for each row execute function public.veto_discovery_sr_immutable();

create or replace function public.veto_discovery_sr_score_friction()
returns integer
language plpgsql security definer set search_path=''
as $$
declare inserted integer := 0;
begin
 with eligible as (
   select h.id as hypothesis_id, h.registered_at, h.direction, o.id as outcome_id,
     o.hypothesis_move_pct as gross_move
   from public.veto_discovery_sr_hypotheses h
   join public.veto_discovery_sr_outcomes o on o.hypothesis_id=h.id
   where h.direction in ('UP','DOWN')
     and o.status in ('SUPPORTED','NOT_SUPPORTED')
     and o.hypothesis_move_pct is not null
     and o.quote_received_at is not null
     and h.registered_at<o.quote_received_at
     and o.future_request_id>h.baseline_request_id
     and o.quote_received_at>=h.target_at
     and o.quote_received_at<=h.target_at+interval '2 minutes'
     and not exists (
       select 1 from public.veto_discovery_sr_friction_stress x
       where x.hypothesis_id=h.id and x.friction_bps=10
     )
   order by o.assessed_at asc,o.id
   limit 200
 ), scenarios as (
   select e.*, b.friction_bps,
     (e.gross_move-b.friction_bps::double precision/100.0) as net_move,
     case when (extract(week from e.registered_at)::integer % 2) = 0
        then 'VALIDATION_WEEK'::text else 'EXPLORATION_WEEK'::text end as time_cohort
   from eligible e
   cross join (values(10),(25),(50)) b(friction_bps)
 )
 insert into public.veto_discovery_sr_friction_stress
   (hypothesis_id,outcome_id,friction_bps,gross_directional_move_pct,
    after_assumed_friction_pct,status,cohort,registered_at)
 select hypothesis_id,outcome_id,friction_bps,gross_move,net_move,
   case when net_move>0 then 'ABOVE_ZERO' else 'NOT_ABOVE_ZERO' end,
   time_cohort,registered_at
 from scenarios
 on conflict(hypothesis_id,friction_bps) do nothing;
 get diagnostics inserted=row_count;
 return inserted;
end $$;
revoke all on function public.veto_discovery_sr_score_friction() from public,anon,authenticated;

select cron.schedule('veto-discovery-friction-sensitivity-minute','* * * * *',
  'select public.veto_discovery_sr_score_friction()');
