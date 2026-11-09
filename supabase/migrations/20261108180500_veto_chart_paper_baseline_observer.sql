-- Forward-paper baseline allows an actual entry on the NEXT observed market quote.
-- This is not a guaranteed-profit strategy, just a small monitored paper allocation.
alter table public.veto_chart_paper_agents
 drop constraint if exists veto_chart_paper_agents_strategy_check;
alter table public.veto_chart_paper_agents
 add constraint veto_chart_paper_agents_strategy_check
 check(strategy in ('MOMENTUM','MEAN_REVERSION','BREAKOUT','BASELINE_DCA'));

-- Only the public observer and owner dashboard may invoke the internal view helper.
revoke all on function public.veto_chart_paper_view_run(uuid) from anon,authenticated,public;

-- Show the newest public observer (Baseline) without changing the prior
-- Momentum observer's existing recorded strategy or its historical decisions.
create or replace function public.veto_chart_paper_observer()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(
  (select public.veto_chart_paper_view_run(id)
   from public.veto_chart_paper_agents
   where public_observer order by created_at desc limit 1),
  pg_catalog.jsonb_build_object('status','UNAVAILABLE','mode','FORWARD_PAPER'))
$$;
revoke all on function public.veto_chart_paper_observer() from public,anon,authenticated;
grant execute on function public.veto_chart_paper_observer() to anon,authenticated;

insert into public.veto_chart_paper_agents
 (public_observer,symbol,strategy,risk_mode,status,initial_usd,cash_usd,high_water_usd)
select true,'BTC','BASELINE_DCA','balanced','RUNNING',1000,1000,1000
where not exists (select 1 from public.veto_chart_paper_agents
 where public_observer and strategy='BASELINE_DCA');
