-- Public read-only Paper Arena. Each agent is a real prospective server run.
-- No synthetic fills, no permission to mutate agent state from anon clients.
create or replace function public.veto_chart_paper_public_runs()
returns jsonb language sql stable security definer set search_path='' as $$
 select pg_catalog.jsonb_build_object('runs',coalesce((
   select pg_catalog.jsonb_agg(public.veto_chart_paper_view_run(id)
      order by case strategy when 'VETO_GUARDED' then 0
        when 'BASELINE_DCA' then 1 else 2 end,created_at desc)
   from (select id,strategy,created_at
     from public.veto_chart_paper_agents where public_observer=true
     order by created_at desc limit 5) r
 ),'[]'::jsonb))
$$;
revoke all on function public.veto_chart_paper_public_runs() from public,anon,authenticated;
grant execute on function public.veto_chart_paper_public_runs() to anon,authenticated;

-- Starting an entirely new VP-01 public run records nothing retroactively.
insert into public.veto_chart_paper_agents
 (public_observer,symbol,strategy,risk_mode,status,initial_usd,cash_usd,high_water_usd)
select true,'BTC','VETO_GUARDED','balanced','RUNNING',1000,1000,1000
where not exists(
 select 1 from public.veto_chart_paper_agents where public_observer=true
 and strategy='VETO_GUARDED'
);
