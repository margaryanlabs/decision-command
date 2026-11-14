-- VETO CHARTS V180 · STAGING ONLY / REVIEW PROPOSAL
-- STAGING ONLY. NOT IN supabase/migrations. DO NOT APPLY LIVE.
-- From exact LABS2 control SQL and V175 risk-halt staged worker SQL.
-- No table creation, migration, external orders, merchant changes or
-- change to institutional Intelligence database. Two-owner A/B, RLS,
-- operator scheduling, quote freshness, rollback and race tests required.
-- Policy: Free = one active private agent, $1000 max virtual capital,
-- three LIFETIME virtual CLOSE fills (BUY/WAIT/ticks do not consume credit).
-- Pro requires server-verified unexpired same-project membership/legacy.
-- Revocation overrides legacy; Research launch is not enabled.
-- Expired paid owners revert to unused Free trial, not unlimited Paper.
-- Paused / halted open virtual longs must still be modeled CLOSED from
-- the NEXT fresh observed quote; no retroactive fill or artificial mark.

begin;

-- Mandatory permission preflight BEFORE replacing any SECURITY DEFINER RPC.
-- A fresh function created without restricted grants would receive PostgreSQL
-- default PUBLIC EXECUTE; therefore this proposal refuses that environment.
-- Existing CREATE OR REPLACE preserves grants, it must never silently widen.
DO $v180_permissions$
DECLARE
 v_control oid:=pg_catalog.to_regprocedure(
  'public.veto_chart_paper_control(text,uuid,text,text,text,numeric)');
 v_list oid:=pg_catalog.to_regprocedure(
  'public.veto_chart_paper_worker_list()');
 v_record oid:=pg_catalog.to_regprocedure(
  'public.veto_chart_paper_worker_record(uuid,numeric,timestamp with time zone,text,text)');
BEGIN
 IF v_control IS NULL OR v_list IS NULL OR v_record IS NULL THEN
  RAISE EXCEPTION 'V180_REQUIRED_EXISTING_RPC_MISSING';
 END IF;
 IF pg_catalog.has_function_privilege('anon',v_control,'EXECUTE')
  OR pg_catalog.has_function_privilege('anon',v_list,'EXECUTE')
  OR pg_catalog.has_function_privilege('anon',v_record,'EXECUTE')
  OR pg_catalog.has_function_privilege('authenticated',v_list,'EXECUTE')
  OR pg_catalog.has_function_privilege('authenticated',v_record,'EXECUTE')
  OR NOT pg_catalog.has_function_privilege('authenticated',v_control,'EXECUTE')
  OR NOT pg_catalog.has_function_privilege('service_role',v_list,'EXECUTE')
  OR NOT pg_catalog.has_function_privilege('service_role',v_record,'EXECUTE')
 THEN
  RAISE EXCEPTION 'V180_EXISTING_RPC_GRANTS_UNSAFE';
 END IF;
 IF EXISTS (
  SELECT 1
  FROM (VALUES ('anon'), ('authenticated')) AS client(role_name)
  CROSS JOIN (VALUES ('public.veto_chart_paper_agents'),
    ('public.veto_chart_paper_fills'), ('public.veto_chart_paper_ticks'),
    ('public.vc_billing_memberships'), ('public.vc_entitlements')) AS ledger(table_name)
  WHERE pg_catalog.has_table_privilege(client.role_name, ledger.table_name,
    'INSERT, UPDATE, DELETE, TRUNCATE')
    OR pg_catalog.has_any_column_privilege(client.role_name, ledger.table_name,
      'INSERT, UPDATE')
 ) THEN
  RAISE EXCEPTION 'V180_BILLING_OR_LEDGER_DML_GRANTS_UNSAFE';
 END IF;
END $v180_permissions$;

CREATE OR REPLACE FUNCTION public.veto_chart_paper_control(p_action text, p_run_id uuid DEFAULT NULL::uuid, p_symbol text DEFAULT 'BTC'::text, p_strategy text DEFAULT 'MOMENTUM'::text, p_risk text DEFAULT 'balanced'::text, p_initial_usd numeric DEFAULT 1000)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid := (select auth.uid());
 a text:=upper(trim(p_action));
 s text:=upper(trim(p_symbol));
 st text:=upper(trim(p_strategy));
 risk text:=lower(trim(p_risk));
 r public.veto_chart_paper_agents%rowtype;
 n integer;
 v_pro boolean:=false;
 v_closed bigint:=0;
begin
 if u is null then raise exception 'SIGN_IN_REQUIRED'; end if;
 if p_action is null or a not in ('START','PAUSE','RESUME')
  then raise exception 'INVALID_ACTION'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text));
 -- Run access is owner-serialized and never trusts client plan claims.
 -- PAUSE remains available after expiry, revoke or backend downtime.
 if a in ('START','RESUME') then
  select coalesce((
   select m.plan_code='PRO'
     and m.status in ('active','cancel_at_period_end')
     and m.active_from<=clock_timestamp()
     and m.active_until>clock_timestamp()
   from public.vc_billing_memberships m where m.user_id=u
  ), exists(select 1 from public.vc_entitlements e
    where e.user_id=u and e.tier='PRO'
      and e.active_until>clock_timestamp())) into v_pro;
  if not v_pro then
   select count(*) into v_closed
    from public.veto_chart_paper_fills f
    join public.veto_chart_paper_agents owned on owned.id=f.run_id
    where owned.owner_user_id=u and not owned.public_observer
     and f.action='CLOSE';
   if v_closed>=3 then raise exception 'FREE_PAPER_TRIAL_EXHAUSTED'; end if;
  end if;
 end if;
 if a='START' then
  if p_symbol is null or p_strategy is null or p_risk is null
   or s not in ('BTC','ETH','SOL') or st not in ('VETO_GUARDED','MOMENTUM','MEAN_REVERSION','BREAKOUT')
    or risk not in ('conservative','balanced','aggressive')
    then raise exception 'INVALID_CONFIGURATION'; end if;
  if p_initial_usd is null or p_initial_usd<1 or p_initial_usd>1000000000000
    then raise exception 'INVALID_VIRTUAL_CAPITAL'; end if;
  select count(*) into n from public.veto_chart_paper_agents
   where owner_user_id=u and status='RUNNING';
  if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
  if not v_pro then
   select count(*) into n from public.veto_chart_paper_agents
    where owner_user_id=u and (status='RUNNING' or qty>0);
   if n>=1 then raise exception 'FREE_ONE_ACTIVE_AGENT'; end if;
   if p_initial_usd>1000 then raise exception 'FREE_VIRTUAL_CAPITAL_LIMIT'; end if;
  end if;
  select count(*) into n from public.veto_chart_paper_agents where owner_user_id=u;
  if n>=30 then raise exception 'MAX_THIRTY_TOTAL_AGENTS'; end if;
  insert into public.veto_chart_paper_agents
   (owner_user_id,public_observer,symbol,strategy,risk_mode,status,initial_usd,cash_usd,high_water_usd)
   values (u,false,s,st,risk,'RUNNING',p_initial_usd,p_initial_usd,p_initial_usd)
   returning * into r;
 else
  if p_run_id is null then raise exception 'RUN_ID_REQUIRED'; end if;
  select * into r from public.veto_chart_paper_agents
   where id=p_run_id and owner_user_id=u and not public_observer for update;
  if not found then raise exception 'AGENT_NOT_FOUND'; end if;
  if r.status='RISK_HALTED' then
   -- PAUSE must not change RISK_HALTED into PAUSED: that would remove
   -- the forced next-fresh protective CLOSE path from worker_record.
   -- Acknowledging PAUSE is safe, while RESUME remains forbidden.
   if a='RESUME' then raise exception 'RISK_HALT_REQUIRES_REVIEW'; end if;
   return pg_catalog.jsonb_build_object(
    'id',r.id,'status','RISK_HALTED','symbol',r.symbol,
    'strategy',r.strategy,'risk_mode',r.risk_mode,'mode','FORWARD_PAPER');
  end if;
  if a='RESUME' and not v_pro and r.initial_usd>1000 then
   raise exception 'FREE_VIRTUAL_CAPITAL_LIMIT';
  end if;
  if a='RESUME' and r.status<>'RUNNING' then
    select count(*) into n from public.veto_chart_paper_agents
     where owner_user_id=u and status='RUNNING';
    if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
    if not v_pro then
     select count(*) into n from public.veto_chart_paper_agents
      where owner_user_id=u and id<>r.id and (status='RUNNING' or qty>0);
     if n>=1 then raise exception 'FREE_ONE_ACTIVE_AGENT'; end if;
    end if;
  end if;
  update public.veto_chart_paper_agents set
   status=case when a='PAUSE' then 'PAUSED' else 'RUNNING' end,
   updated_at=clock_timestamp()
   where id=r.id returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'status',r.status,'symbol',r.symbol,
  'strategy',r.strategy,'risk_mode',r.risk_mode,'mode','FORWARD_PAPER');
end $function$;

CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_list()
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'id',id,'symbol',symbol,'strategy',strategy)), '[]'::jsonb)
 from (select id,symbol,strategy from public.veto_chart_paper_agents
  where status='RUNNING' or (status in ('PAUSED','RISK_HALTED') and qty>0)
  order by case when status='RISK_HALTED' then 0
                when status='PAUSED' then 1 else 2 end, updated_at limit 30) r
$function$;

CREATE OR REPLACE FUNCTION public.veto_chart_paper_worker_record(p_id uuid, p_price numeric, p_at timestamp with time zone, p_signal text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 r public.veto_chart_paper_agents%rowtype;
 v_owner uuid;v_pro boolean:=true;v_closed bigint:=0;
 v_free_overlap boolean:=false;
 slot timestamptz;
 v_now timestamptz:=clock_timestamp();
 v_price numeric;v_qty numeric;v_notional numeric;v_fee numeric;v_cash numeric;
 v_basis numeric;v_realized numeric;v_fees numeric;v_equity numeric;v_high numeric;
 v_pnl numeric:=0;v_decision text:='WAIT';v_reason text;
 v_signal text:=upper(trim(p_signal));
 v_exposure numeric;v_stop numeric;v_target numeric;
 v_status text;
begin
 if p_id is null or p_price is null or p_price<=0 or p_price>10000000000
  or p_at is null or not pg_catalog.isfinite(p_at) or p_at>v_now
  or p_at<v_now-interval '40 seconds'
  or p_signal is null or v_signal not in ('BUY','SELL','WAIT')
  or p_reason is null or char_length(p_reason)>300
  then raise exception 'INVALID_FRESH_MARKET_OBSERVATION'; end if;
 slot:=date_trunc('minute',p_at);
 -- Lock owner before agent row; matches control START/RESUME order.
 select owner_user_id into v_owner from public.veto_chart_paper_agents
  where id=p_id;
 if v_owner is not null then
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_owner::text));
 end if;
 select * into r from public.veto_chart_paper_agents where id=p_id for update;
 if not found or (r.status<>'RUNNING' and not (r.status in ('PAUSED','RISK_HALTED') and r.qty>0))
  then return pg_catalog.jsonb_build_object('state','INACTIVE'); end if;
 if (r.last_slot is not null and slot<=r.last_slot)
  or (r.last_observed_at is not null and p_at<=r.last_observed_at)
  then return pg_catalog.jsonb_build_object('state','DUPLICATE'); end if;
 -- Recheck age after lock acquisition. A blocked request can age out.
 v_now:=clock_timestamp();
 if p_at>v_now or p_at<v_now-interval '40 seconds' then
   raise exception 'INVALID_FRESH_MARKET_OBSERVATION';
 end if;
 -- Only prices observed after START can create fills; no backdated execution.
 if p_at<r.created_at then return pg_catalog.jsonb_build_object('state','BEFORE_START'); end if;
 v_cash:=r.cash_usd;v_qty:=r.qty;v_basis:=r.basis_usd;v_realized:=r.realized_usd;
 v_fees:=r.fees_usd;v_status:=r.status;
 v_reason:=left(trim(p_reason),300);
 -- Pause prevents new entries while preserving marked value and protective
 -- exits on any already-open position. Drawdown gate overrides strategy.
 if r.status='PAUSED' then
   v_signal:='WAIT';
   v_reason:='PAUSED_NO_NEW_ENTRIES | ' || v_reason;
 end if;
 -- After risk-halt, permit only a fresh, source-observed modeled exit.
 -- Never re-enable strategy entries. Keep status RISK_HALTED after closing.
 if r.status='RISK_HALTED' then
   v_signal:='SELL';
   v_reason:='HALTED_OPEN_POSITION_EXIT | ' || v_reason;
 end if;
 -- Private runs must prove Pro via same-project DB evidence; otherwise
 -- count ONLY completed virtual CLOSE fills across all lifetime runs.
 -- Owner lock above serializes concurrent workers against control.
 if not r.public_observer then
  if r.owner_user_id is null then
   v_pro:=false;
   v_signal:=case when v_qty>0 then 'SELL' else 'WAIT' end;
   v_reason:='MISSING_PRIVATE_OWNER | '||v_reason;
   if v_qty=0 then v_status:='PAUSED'; end if;
  else
   select coalesce((
   select m.plan_code='PRO'
     and m.status in ('active','cancel_at_period_end')
     and m.active_from<=clock_timestamp()
     and m.active_until>clock_timestamp()
   from public.vc_billing_memberships m where m.user_id=r.owner_user_id
  ), exists(select 1 from public.vc_entitlements e
    where e.user_id=r.owner_user_id and e.tier='PRO'
      and e.active_until>clock_timestamp())) into v_pro;
   if not v_pro then
    select count(*) into v_closed
     from public.veto_chart_paper_fills f
     join public.veto_chart_paper_agents owned on owned.id=f.run_id
     where owned.owner_user_id=r.owner_user_id
      and not owned.public_observer and f.action='CLOSE';
    if r.initial_usd>1000 then
     -- A former paid bot above the Free cap may only close old exposure.
     v_signal:=case when v_qty>0 then 'SELL' else 'WAIT' end;
     if v_status='RUNNING' then v_status:='PAUSED'; end if;
     v_reason:='FREE_VIRTUAL_CAPITAL_LIMIT | '||v_reason;
    elsif v_closed>=3 and v_qty>0 then
     -- Close already-open modeled longs ONLY on the next fresh price.
     v_signal:='SELL';
     v_reason:='FREE_TRIAL_EXHAUSTED_FORWARD_EXIT | '||v_reason;
    elsif v_closed>=3 and v_qty=0 then
     v_signal:='WAIT';v_status:='PAUSED';
     v_reason:='FREE_TRIAL_THREE_CLOSED | '||v_reason;
    elsif exists(
      select 1 from public.veto_chart_paper_agents older
       where older.owner_user_id=r.owner_user_id and older.id<>r.id
        and (older.status='RUNNING' or older.qty>0)
        and (older.created_at<r.created_at
           or (older.created_at=r.created_at and older.id<r.id))
    ) then
     v_free_overlap:=true;
     if v_qty>0 then
      -- A former Pro may still have several open virtual longs.
      -- Under Free retain the oldest run; liquidate a newer overlap
      -- ONLY at the next observed fresh quote with existing costs.
      v_signal:='SELL';
      v_reason:='FREE_DOWNGRADE_OVERLAP_EXIT | '||v_reason;
     else
      -- Stop legacy parallel Free bots opening new positions.
      v_signal:='WAIT';v_status:='PAUSED';
      v_reason:='FREE_SINGLE_AGENT | '||v_reason;
     end if;
    end if;
   end if;
  end if;
 end if;
 if r.qty>0 and r.high_water_usd>0
    and (r.cash_usd+r.qty*p_price)<r.high_water_usd*.90 then
   v_signal:='SELL';
   v_reason:='PORTFOLIO_DRAWDOWN_RISK_EXIT | ' || v_reason;
 end if;
 v_exposure:=case r.risk_mode when 'conservative' then .12
   when 'aggressive' then .42 else .25 end;
 -- Never open a fresh position if entry fees/slippage alone would breach
 -- the existing 10% portfolio drawdown boundary. For a flat portfolio,
 -- mark-to-market after the proposed BUY is cash minus actual entry costs.
 -- This is a pre-trade veto, not a simulated fill or retroactive correction.
 if v_qty=0 and v_signal='BUY' and r.high_water_usd>0 and
    v_cash-v_cash*v_exposure*(.0007+.0002/(1+.0002))<r.high_water_usd*.90
 then
   v_signal:='WAIT';
   v_reason:='ENTRY_VETO_DRAWDOWN_COST_FLOOR | ' || v_reason;
 end if;
 v_stop:=case r.risk_mode when 'conservative' then .006
   when 'aggressive' then .022 else .012 end;
 v_target:=case r.risk_mode when 'conservative' then .011
   when 'aggressive' then .038 else .022 end;
 if v_qty>0 and (v_signal='SELL'
  or p_price<=v_basis*(1-v_stop) or p_price>=v_basis*(1+v_target)
  or r.last_fill_at < v_now-interval '240 minutes') then
   v_price:=p_price*(1-.0002); -- adverse execution slippage, 2bp per side
   v_notional:=v_qty*v_price;
   v_fee:=v_notional*.0007; -- hypothetical taker fee 7bp
   v_pnl:=v_notional-v_fee-v_qty*v_basis;
   v_cash:=v_cash+v_notional-v_fee;
   v_realized:=v_realized+v_pnl;v_fees:=v_fees+v_fee;
   v_decision:='CLOSE';v_reason:=case when p_price<=v_basis*(1-v_stop) then
    'RISK_STOP | ' when p_price>=v_basis*(1+v_target) then 'TAKE_PROFIT | '
    when r.last_fill_at<v_now-interval '240 minutes' then 'TIME_EXIT | '
    else 'STRATEGY_EXIT | ' end || v_reason;
   insert into public.veto_chart_paper_fills(run_id,slot,action,symbol,strategy,
    market_price,modeled_price,qty,notional_usd,fee_usd,pnl_usd,balance_after_usd,
    reason,observed_at)
    values(r.id,slot,'CLOSE',r.symbol,r.strategy,p_price,v_price,v_qty,v_notional,
     v_fee,v_pnl,v_cash,v_reason,p_at);
   v_qty:=0;v_basis:=0;
 elsif v_qty=0 and v_signal='BUY'
    and (r.last_fill_at is null or r.last_fill_at<v_now-interval '3 minutes') then
   v_notional:=v_cash*v_exposure;
   v_price:=p_price*(1+.0002);
   v_fee:=v_notional*.0007;
   if v_cash>=v_notional+v_fee and v_notional>=.01 then
    v_qty:=v_notional/v_price;
    v_cash:=v_cash-v_notional-v_fee;
    v_basis:=(v_notional+v_fee)/v_qty; -- entry fee included in cost basis
    v_fees:=v_fees+v_fee;
    v_decision:='BUY';v_reason:='FORWARD_SIGNAL | '||v_reason;
    insert into public.veto_chart_paper_fills(run_id,slot,action,symbol,strategy,
     market_price,modeled_price,qty,notional_usd,fee_usd,pnl_usd,balance_after_usd,
     reason,observed_at)
     values(r.id,slot,'BUY',r.symbol,r.strategy,p_price,v_price,v_qty,v_notional,
      v_fee,0,v_cash+v_qty*p_price,v_reason,p_at);
   else v_reason:='INSUFFICIENT_CASH | '||v_reason; end if;
 elsif v_qty=0 and v_signal='BUY' then
   v_reason:='ENTRY_COOLDOWN | '||v_reason;
 end if;
 v_equity:=v_cash+v_qty*p_price;
 v_high:=greatest(r.high_water_usd,v_equity);
 if v_high>0 and v_equity < v_high*.90 then
   v_status:='RISK_HALTED';
   v_reason:='MAX_DRAWDOWN_GUARD | '||v_reason;
   -- Preserve the modeled CLOSE/tick linkage when a halted position exits
   -- below the high-water threshold. Otherwise the fill has no matching tick.
   -- Preserve both BUY and CLOSE, since modeled fills already exist.
   -- HALT is only a stand-alone tick when there was no modeled execution.
   if v_decision not in ('BUY','CLOSE') then v_decision:='HALT'; end if;
 end if;
 -- Downgrade from Pro may leave several previously open longs.
 -- After modeled CLOSE of a newer overlapping run, keep it paused.
 if not v_pro and not r.public_observer and v_free_overlap
  and v_qty=0 and v_status='RUNNING' then
   v_status:='PAUSED';
   v_reason:='FREE_OVERLAP_CLOSED | '||v_reason;
 end if;
 -- After the third completed virtual CLOSE, pause the now-flat Free run.
 -- Protect open positions regardless of paid status or trial exhaustion.
 if not v_pro and not r.public_observer and v_qty=0
  and (v_closed+case when v_decision='CLOSE' then 1 else 0 end)>=3
  and v_status='RUNNING' then
   v_status:='PAUSED';
   v_reason:='FREE_TRIAL_COMPLETED | '||v_reason;
 end if;
 update public.veto_chart_paper_agents set
 cash_usd=v_cash,qty=v_qty,basis_usd=v_basis,realized_usd=v_realized,
 fees_usd=v_fees,high_water_usd=v_high,
 last_slot=slot,last_price=p_price,last_observed_at=p_at,
 last_fill_at=case when v_decision in ('BUY','CLOSE') then v_now else r.last_fill_at end,
 tick_count=tick_count+1,status=v_status,
 last_decision=v_decision,last_reason=v_reason,updated_at=v_now
 where id=r.id;
 insert into public.veto_chart_paper_ticks(run_id,slot,observed_at,market_price,
  decision,reason,equity_usd)
  values(r.id,slot,p_at,p_price,v_decision,v_reason,v_equity);
 return pg_catalog.jsonb_build_object('state','RECORDED','action',v_decision,'equity',v_equity,
  'pnl',v_pnl,'observed_at',p_at,'recorded_at',v_now,'status',v_status);
end $function$;

commit;
