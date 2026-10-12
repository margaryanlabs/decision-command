-- Deployed via Supabase migration: veto_paper_owner_automation_trace_20261012
-- Read-only, owner-scoped automation status, not trade authority.

CREATE OR REPLACE FUNCTION public.veto_get_paper_automation_trace(p_limit integer DEFAULT 10)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner uuid := auth.uid();
  v_portfolio uuid;
  v_rows jsonb := '[]'::jsonb;
  v_limit integer := greatest(1,least(coalesce(p_limit,10),25));
begin
  if v_owner is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  select p.paper_portfolio_id into v_portfolio
    from veto.paper_portfolios p
    where p.owner_user_id=v_owner and p.status='ACTIVE'
    limit 1;
  if v_portfolio is null then
    return pg_catalog.jsonb_build_object('portfolio_id',null,'cycles',v_rows,'read_at',now());
  end if;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)),'[]'::jsonb)
    into v_rows from (
      select c.autonomy_cycle_id,c.symbol,c.mode,c.final_state,
             c.reasons,c.data_gaps,c.created_at,c.admission_event_ts,
             c.selected_strategy_id
      from veto.bot_autonomy_cycles c
      where c.paper_portfolio_id=v_portfolio
      order by c.created_at desc,c.autonomy_cycle_id desc limit v_limit
    ) t;
  return pg_catalog.jsonb_build_object(
    'portfolio_id',v_portfolio,'cycles',v_rows,'read_at',now()
  );
end
$function$
;
REVOKE ALL ON FUNCTION public.veto_get_paper_automation_trace(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.veto_get_paper_automation_trace(integer) TO authenticated;
