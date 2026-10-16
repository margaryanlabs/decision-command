-- Governed Paper Observatory, read-only: the already existing VETO
-- Trade Admission -> Autonomy -> Execution Gate -> PAPER Fills ledger.
-- SQL Paper Lab is a DIFFERENT engine, never mix fills or mark them as parity.
-- Per-owner authorization is mandatory because these private tables have no
-- public read grants; this function performs no trade or account mutation.
create or replace function public.veto_governed_paper_observatory()
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
  v_uid uuid := (select auth.uid());
  p veto.paper_portfolios%rowtype;
  v_last_cycle_at timestamptz;
  v_fresh boolean;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into p from veto.paper_portfolios owned
  where owned.owner_user_id=v_uid and owned.status='ACTIVE'
  order by owned.updated_at desc limit 1;

  if not found then
    return jsonb_build_object(
      'protocol','GOVERNED_PAPER_OBSERVATORY_V1',
      'status','NO_ACTIVE_PORTFOLIO','fresh',false,
      'last_cycle_at',null,'portfolio',null,
      'cycles','[]'::jsonb,'intents','[]'::jsonb,
      'fills','[]'::jsonb,'positions','[]'::jsonb,
      'execution_parity_verified',false,
      'live_execution_authority',false);
  end if;

  select max(c.created_at) into v_last_cycle_at
  from veto.bot_autonomy_cycles c
  where c.paper_portfolio_id=p.paper_portfolio_id;
  v_fresh := coalesce(
    v_last_cycle_at >= clock_timestamp()-interval '3 minutes'
    and v_last_cycle_at <= clock_timestamp()+interval '5 seconds',false);

  return jsonb_build_object(
    'protocol','GOVERNED_PAPER_OBSERVATORY_V1',
    'status',case when v_fresh then 'GOVERNED_OBSERVING'
                  else 'GOVERNOR_STALE' end,
    'fresh',v_fresh,
    'last_cycle_at',v_last_cycle_at,
    'execution_parity_verified',false,
    'live_execution_authority',false,
    'portfolio',jsonb_build_object(
      'id',p.paper_portfolio_id,'name',p.name,'status',p.status,
      'initial_usd',p.starting_equity_usd,'cash_usd',p.cash_usd,
      'realized_pnl_usd',p.realized_pnl_usd,'fees_usd',p.fees_usd,
      'funding_usd',p.funding_usd,'source_class',p.source_class,
      'capital_authority',p.capital_authority,
      'updated_at',p.updated_at,
      'grants_execution_authority',false,
      'observed_equity_eligible',false),
    'cycles',coalesce((
      select jsonb_agg(to_jsonb(c) order by c.created_at desc) from (
        select x.autonomy_cycle_id::text id,x.symbol,x.direction,x.mode,
          x.final_state,x.created_at,x.admission_event_ts,
          x.reasons,x.data_gaps,x.selected_strategy_id,
          x.orchestrator_version
        from veto.bot_autonomy_cycles x
        where x.paper_portfolio_id=p.paper_portfolio_id
        order by x.created_at desc limit 16
      ) c
    ),'[]'::jsonb),
    'intents',coalesce((
      select jsonb_agg(to_jsonb(i) order by i.evaluated_at desc) from (
        select x.intent_id::text id,x.autonomy_cycle_id::text cycle_id,
          x.instrument_id symbol,x.side,x.mode,x.gate_decision,
          x.gate_reasons,x.requested_notional_usd,x.approved_notional_usd,
          x.decision_confidence,x.execution_state,
          x.estimated_fill_ratio,x.estimated_execution_cost_bps,
          x.leverage,x.margin_mode,x.decision_expires_at,x.evaluated_at,
          x.control_version
        from veto.paper_execution_intents x
        where x.paper_portfolio_id=p.paper_portfolio_id and x.user_id=v_uid
        order by x.evaluated_at desc limit 25
      ) i
    ),'[]'::jsonb),
    'fills',coalesce((
      select jsonb_agg(to_jsonb(f) order by f.filled_at desc) from (
        select x.fill_id::text id,i.autonomy_cycle_id::text cycle_id,
          i.instrument_id symbol,i.side,i.mode,
          x.venue,x.reference_price,x.fill_price,x.filled_quantity,
          x.filled_notional_usd,x.modeled_execution_cost_bps,
          x.filled_at,x.model_version,
          proof.stop_trigger_price_usd stop_price,
          proof.target_trigger_price_usd target_price,
          coalesce(proof.coverage_state,'MISSING') protection_coverage
        from veto.paper_execution_fills x
        join veto.paper_execution_intents i on i.intent_id=x.intent_id
        left join veto.paper_protective_requirements proof on proof.fill_id=x.fill_id
        where i.paper_portfolio_id=p.paper_portfolio_id
          and i.user_id=v_uid and i.mode='PAPER'
          and i.gate_decision='ACCEPT'
        order by x.filled_at desc limit 25
      ) f
    ),'[]'::jsonb),
    'positions',coalesce((
      select jsonb_agg(to_jsonb(s) order by s.updated_at desc) from (
        select x.paper_position_id::text id,x.symbol,x.side,
          x.size_base,x.notional_usd,x.entry_price,x.mark_price,
          x.unrealized_pnl_usd,x.leverage,x.liquidation_price,
          x.instrument_mode,x.margin_mode,x.opened_at,x.updated_at
        from veto.paper_portfolio_positions x
        where x.paper_portfolio_id=p.paper_portfolio_id
        order by x.updated_at desc limit 20
      ) s
    ),'[]'::jsonb)
  );
end;
$fn$;
revoke all on function public.veto_governed_paper_observatory()
  from public,anon,authenticated;
grant execute on function public.veto_governed_paper_observatory()
  to authenticated;
