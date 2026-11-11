-- VP02 forward paper safety patch: pauses do not freeze an open risk,
-- and an emergency drawdown threshold triggers a modeled CLOSE rather than
-- leaving a stale uncontrolled position in a halted run.
-- No changes to observed historical receipts or exchange accounts.
create or replace function public.veto_chart_paper_worker_list()
returns jsonb language sql security definer set search_path='' as $$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'id',id,'symbol',symbol,'strategy',strategy)), '[]'::jsonb)
 from (select id,symbol,strategy from public.veto_chart_paper_agents
  where status='RUNNING' or (status='PAUSED' and qty>0) order by updated_at limit 30) r
$$;
revoke all on function public.veto_chart_paper_worker_list() from public,anon,authenticated;
grant execute on function public.veto_chart_paper_worker_list() to service_role;

create or replace function public.veto_chart_paper_worker_record(
 p_id uuid,p_price numeric,p_at timestamptz,p_signal text,p_reason text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 r public.veto_chart_paper_agents%rowtype;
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
  or p_at is null or p_at>v_now+interval '3 seconds'
  or p_at<v_now-interval '40 seconds' or v_signal not in ('BUY','SELL','WAIT')
  or p_reason is null or char_length(p_reason)>300
  then raise exception 'INVALID_FRESH_MARKET_OBSERVATION'; end if;
 slot:=date_trunc('minute',p_at);
 select * into r from public.veto_chart_paper_agents where id=p_id for update;
 if not found or (r.status<>'RUNNING' and not (r.status='PAUSED' and r.qty>0))
  then return pg_catalog.jsonb_build_object('state','INACTIVE'); end if;
 if r.last_slot is not null and slot<=r.last_slot
  then return pg_catalog.jsonb_build_object('state','DUPLICATE'); end if;
 -- Only prices received after START can create fills; no backdated execution.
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
 if r.qty>0 and r.high_water_usd>0
    and (r.cash_usd+r.qty*p_price)<r.high_water_usd*.90 then
   v_signal:='SELL';
   v_reason:='PORTFOLIO_DRAWDOWN_RISK_EXIT | ' || v_reason;
 end if;
 v_exposure:=case r.risk_mode when 'conservative' then .12
   when 'aggressive' then .42 else .25 end;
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
   v_decision:='HALT';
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
end $$;
revoke all on function public.veto_chart_paper_worker_record(uuid,numeric,timestamptz,text,text)
 from public,anon,authenticated;
grant execute on function public.veto_chart_paper_worker_record(uuid,numeric,timestamptz,text,text)
 to service_role;

