-- Auditable SQL definitions currently deployed in Supabase for migration
-- veto_paper_owner_safe_create_and_read_activity_20261012
-- This is a SOURCE SNAPSHOT; do not rerun blindly.

CREATE OR REPLACE FUNCTION public.veto_create_paper_portfolio_once(p_starting_equity_usd numeric, p_name text DEFAULT 'VETO Paper Portfolio'::text)
 RETURNS TABLE(paper_portfolio_id uuid, created boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner uuid := auth.uid();
  v_portfolio uuid;
  v_created boolean := false;
begin
  if v_owner is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  if p_starting_equity_usd is null or
     p_starting_equity_usd not in (100,1000,10000,100000,1000000) then
    raise exception 'INVALID_PAPER_STARTING_BALANCE' using errcode='22023';
  end if;
  if p_name is null or length(trim(p_name)) not between 1 and 80 then
    raise exception 'INVALID_PAPER_ACCOUNT_NAME' using errcode='22023';
  end if;
  insert into veto.paper_portfolios (
    owner_user_id, name, starting_equity_usd, cash_usd, source_class,
    capital_authority, observed_equity_eligible, grants_execution_authority,
    eligible_for_proof_edge
  ) values (
    v_owner, trim(p_name), p_starting_equity_usd, p_starting_equity_usd,
    'PAPER_SIMULATED', 'PAPER_ONLY', false, false, false
  )
  on conflict (owner_user_id) where (status = 'ACTIVE') do nothing
  returning veto.paper_portfolios.paper_portfolio_id into v_portfolio;
  v_created := v_portfolio is not null;
  if v_portfolio is null then
    select p.paper_portfolio_id into v_portfolio
      from veto.paper_portfolios p
     where p.owner_user_id=v_owner and p.status='ACTIVE'
     order by p.created_at desc limit 1;
    if v_portfolio is null then
      raise exception 'PAPER_CREATE_CONFLICT_RETRY' using errcode='40001';
    end if;
  end if;
  return query select v_portfolio, v_created;
end
$function$
;

CREATE OR REPLACE FUNCTION public.veto_get_paper_activity(p_limit integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_owner uuid := auth.uid();
  v_id uuid;
  v_limit integer := greatest(1, least(coalesce(p_limit,30),100));
  v_intents jsonb := '[]'::jsonb;
  v_fills jsonb := '[]'::jsonb;
  v_positions jsonb := '[]'::jsonb;
begin
  if v_owner is null then raise exception 'AUTH_REQUIRED' using errcode='28000'; end if;
  select p.paper_portfolio_id into v_id from veto.paper_portfolios p
   where p.owner_user_id=v_owner and p.status='ACTIVE' limit 1;
  if v_id is null then
    return pg_catalog.jsonb_build_object('portfolio_id',null,'intents',v_intents,
      'fills',v_fills,'positions',v_positions,'read_at',now());
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) into v_intents
  from (
    select i.intent_id,i.instrument_id as symbol,i.side,i.mode,i.gate_decision,
      i.gate_reasons,i.execution_state,i.requested_notional_usd,
      i.approved_notional_usd,i.source_admission_event_ts,i.created_at,
      i.control_version
    from veto.paper_execution_intents i
    where i.paper_portfolio_id=v_id and (i.user_id is null or i.user_id=v_owner)
    order by i.created_at desc,i.intent_id desc limit v_limit
  ) t;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) into v_fills
  from (
    select f.fill_id,f.intent_id,i.instrument_id as symbol,i.side,f.fill_sequence,
      f.venue,f.reference_price,f.fill_price,f.filled_notional_usd,
      f.filled_quantity,f.modeled_execution_cost_bps,f.filled_at,
      a.realized_pnl_delta_usd,a.modeled_transaction_cost_usd,a.applied_at
    from veto.paper_execution_fills f
    inner join veto.paper_execution_intents i on i.intent_id=f.intent_id
      and i.paper_portfolio_id=v_id
    left join veto.paper_fill_applications a on a.fill_id=f.fill_id
      and a.paper_portfolio_id=v_id
    where i.user_id is null or i.user_id=v_owner
    order by f.filled_at desc,f.fill_sequence desc limit v_limit
  ) t;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(t)), '[]'::jsonb) into v_positions
  from (
    select pos.paper_position_id,pos.symbol,pos.side,pos.size_base,
      pos.notional_usd,pos.entry_price,pos.mark_price,
      pos.unrealized_pnl_usd,pos.leverage,pos.updated_at
    from veto.paper_portfolio_positions pos
    where pos.paper_portfolio_id=v_id
    order by pos.updated_at desc,pos.paper_position_id limit v_limit
  ) t;

  return pg_catalog.jsonb_build_object(
    'portfolio_id',v_id,'intents',v_intents,'fills',v_fills,
    'positions',v_positions,'read_at',now()
  );
end
$function$
;

REVOKE ALL ON FUNCTION public.veto_create_paper_portfolio_once(numeric,text) FROM public, anon;
REVOKE ALL ON FUNCTION public.veto_get_paper_activity(integer) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.veto_create_paper_portfolio_once(numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.veto_get_paper_activity(integer) TO authenticated;
