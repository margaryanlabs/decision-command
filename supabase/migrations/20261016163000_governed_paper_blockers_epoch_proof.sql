-- VETO governed PAPER pipeline diagnostics (read-only, owner-bound).
-- Business meaning: WAIT is a valid non-trade and NEVER a trading authorization.
-- This query never uses SQL-only legacy paper agents as a readiness source.
create or replace function public.veto_governed_paper_blocker_diagnostics()
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
  v_uid uuid := (select auth.uid());
  v_portfolio_id uuid;
  v_mode text;
  v_kill boolean;
  v_binding boolean := false;
  v_binding_issue text := 'MISSING';
  v_last_cycle timestamptz;
  v_now timestamptz := clock_timestamp();
  v_rows jsonb := '[]'::jsonb;
  v_total_allocations integer := 0;
  v_total_routes integer := 0;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select p.paper_portfolio_id into v_portfolio_id
  from veto.paper_portfolios p
  where p.owner_user_id=v_uid and p.status='ACTIVE'
    and p.source_class='PAPER_SIMULATED'
    and p.capital_authority='PAPER_ONLY'
    and p.grants_execution_authority=false
  order by p.updated_at desc limit 1;
  if v_portfolio_id is null then
    return jsonb_build_object(
      'protocol','GOVERNED_PAPER_BLOCKERS_V1',
      'observed_at',v_now,'status','NO_ACTIVE_PORTFOLIO',
      'global_blocker','NO_ACTIVE_PORTFOLIO',
      'paper_binding_active',false,'binding_issue','NO_ACTIVE_PORTFOLIO',
      'mode',null,'kill_switch',null,
      'last_governed_cycle_at',null,
      'allocation_count',0,'route_count',0,'assets','[]'::jsonb,
      'execution_authority',false,'live_execution_authority',false
    );
  end if;
  select mode,kill_switch into v_mode,v_kill
    from veto.bot_control_state where singleton=true;
  -- Resetting a Paper Portfolio starts a new immutable capital epoch. An
  -- earlier binding MUST NOT be silently upgraded to the new epoch, otherwise
  -- pending paper execution would restart without explicit operator consent.
  select
    case
      when b.owner_user_id is distinct from v_uid then 'NOT_BOUND_TO_ACCOUNT'
      when b.paper_portfolio_id is distinct from v_portfolio_id
        then 'STALE_PORTFOLIO_EPOCH'
      when b.enabled is distinct from true then 'DISABLED'
      when b.source_class <> 'PAPER_SIMULATED'
        or b.capital_authority <> 'PAPER_ONLY'
        or b.grants_execution_authority is distinct from false
        or b.grants_live_execution_authority is distinct from false
        then 'AUTHORITY_INVALID'
      else 'ACTIVE'
    end,
    coalesce(
      b.enabled and b.owner_user_id=v_uid
      and b.paper_portfolio_id=v_portfolio_id
      and b.source_class='PAPER_SIMULATED'
      and b.capital_authority='PAPER_ONLY'
      and b.grants_execution_authority=false
      and b.grants_live_execution_authority=false,false)
  into v_binding_issue,v_binding
  from veto.paper_autonomy_binding b where b.singleton=true;
  v_binding_issue := coalesce(v_binding_issue,'MISSING');
  v_binding := coalesce(v_binding,false);
  select c.created_at into v_last_cycle
  from veto.bot_autonomy_cycles c
  where c.paper_portfolio_id=v_portfolio_id
    and c.mode='ALGORITHMIC_PAPER'
  order by c.created_at desc limit 1;
  select count(*)::int into v_total_allocations
    from veto.capital_allocation_assessments a
    where a.paper_portfolio_id=v_portfolio_id;
  select count(*)::int into v_total_routes
    from veto.execution_plans e
    where e.paper_portfolio_id=v_portfolio_id;

  with recent_cycles as materialized (
    select c.symbol,c.direction,c.final_state,c.created_at,c.admission_event_ts
    from veto.bot_autonomy_cycles c
    where c.paper_portfolio_id=v_portfolio_id and c.mode='ALGORITHMIC_PAPER'
    order by c.created_at desc limit 128
  ), admissions as (
    select a.symbol,a.direction,a.action,a.candidate_action,
      a.event_ts,a.expires_at,a.net_edge_bps,
      a.required_edge_bps,a.hard_vetoes,a.review_reasons
    from public.veto_trade_admission_latest a
    where a.symbol is not null
    order by a.event_ts desc limit 24
  ), diagnostic_rows as (
    select a.symbol,a.direction,a.action admission_action,
      a.candidate_action,
      a.event_ts admission_at,a.expires_at admission_expires_at,
      a.net_edge_bps,a.required_edge_bps,
      coalesce(a.hard_vetoes,'{}'::text[]) hard_vetoes,
      coalesce(a.review_reasons,'{}'::text[]) review_reasons,
      g.final_state governor_state,g.created_at governor_at,
      x.state allocation_state,x.assessed_at allocation_at,
      r.state route_state,r.created_at route_at,
      case
        when v_mode is distinct from 'ALGORITHMIC_PAPER' or v_kill is distinct from false
          then 'BOT_CONTROL_NOT_PAPER'
        when not v_binding then 'PAPER_PORTFOLIO_NOT_BOUND'
        when a.event_ts is null or a.expires_at is null
          or a.event_ts > v_now+interval '5 seconds'
          or a.event_ts < v_now-interval '2 minutes'
          or a.expires_at <= v_now
          then 'TRADE_ADMISSION_STALE'
        when coalesce(a.action,'WAIT') not in ('ENTER_LONG','ENTER_SHORT')
          then 'TRADE_ADMISSION_WAIT'
        when x.assessed_at is null then 'PAPER_ALLOCATION_MISSING'
        when coalesce(x.state,'UNKNOWN') not in ('ALLOW','REDUCE') then 'PAPER_ALLOCATION_VETO'
        when r.created_at is null then 'PAPER_ROUTE_MISSING'
        when coalesce(r.state,'UNKNOWN') <> 'ROUTE' then 'PAPER_ROUTE_NOT_EXECUTABLE'
        when g.created_at is null or g.created_at < v_now-interval '3 minutes'
          or g.created_at > v_now+interval '5 seconds'
          then 'PAPER_GOVERNOR_STALE'
        when g.final_state <> 'READY' then 'PAPER_GOVERNOR_WAIT'
        else 'PAPER_EXECUTION_GATE_STILL_REQUIRED'
      end blocker
    from admissions a
    left join lateral (
      select c.final_state,c.created_at
      from recent_cycles c where upper(c.symbol)=upper(a.symbol)
        and upper(coalesce(c.direction,''))=upper(a.direction)
      order by c.created_at desc limit 1
    ) g on true
    left join lateral (
      select ca.state,ca.assessed_at,ca.allocation_id
      from veto.capital_allocation_assessments ca
      where ca.paper_portfolio_id=v_portfolio_id
        and upper(ca.instrument_id)=upper(a.symbol)
        and ca.source_admission_event_ts=a.event_ts
        and upper(coalesce(ca.input_snapshot->'admission'->>'action','')) =
          'ENTER_' || upper(a.direction)
      order by ca.assessed_at desc limit 1
    ) x on true
    left join lateral (
      select ep.state,ep.created_at
      from veto.execution_plans ep
      where ep.paper_portfolio_id=v_portfolio_id
        and ep.allocation_id=x.allocation_id
        and ep.source_admission_event_ts=a.event_ts
      order by ep.created_at desc limit 1
    ) r on true
  )
  select coalesce(jsonb_agg(to_jsonb(d) order by d.admission_at desc),'[]'::jsonb)
  into v_rows from diagnostic_rows d;

  return jsonb_build_object(
    'protocol','GOVERNED_PAPER_BLOCKERS_V1',
    'observed_at',v_now,
    'status',case when v_last_cycle is not null
       and v_last_cycle >= v_now-interval '3 minutes'
       and v_last_cycle <= v_now+interval '5 seconds'
       then 'GOVERNOR_CYCLES_FRESH' else 'GOVERNOR_STALE' end,
    'global_blocker',case
       when v_mode is distinct from 'ALGORITHMIC_PAPER' or v_kill is distinct from false
         then 'BOT_CONTROL_NOT_PAPER'
       when not v_binding then 'PAPER_PORTFOLIO_NOT_BOUND'
       when v_last_cycle is null or v_last_cycle < v_now-interval '3 minutes'
            or v_last_cycle > v_now+interval '5 seconds'
         then 'PAPER_GOVERNOR_STALE'
       else 'NO_GLOBAL_VETO_CONFIRMED' end,
    'paper_binding_active',v_binding,'binding_issue',v_binding_issue,
    'mode',v_mode,'kill_switch',v_kill,
    'last_governed_cycle_at',v_last_cycle,
    'allocation_count',v_total_allocations,'route_count',v_total_routes,
    'assets',v_rows,
    'execution_authority',false,'live_execution_authority',false
  );
end;
$fn$;
revoke all on function public.veto_governed_paper_blocker_diagnostics()
 from public,anon,authenticated;
grant execute on function public.veto_governed_paper_blocker_diagnostics()
 to authenticated;
