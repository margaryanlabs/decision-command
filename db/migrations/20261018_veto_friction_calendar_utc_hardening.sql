-- Explicit UTC ISO-week partition regardless of DB session timezone.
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
     case when (extract(week from (e.registered_at at time zone 'UTC'))::integer % 2) = 0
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
