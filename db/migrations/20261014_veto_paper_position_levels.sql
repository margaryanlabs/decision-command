-- VETO Autonomous Paper: owner-bounded custom virtual model exit triggers.
-- No exchange trading or stored stop orders. All edits and decision checks
-- serialize on the SAME row lock; no cross-account state mutation.
alter table veto.paper_lab_runs
 add column if not exists stop_trigger_usd numeric(24,10),
 add column if not exists target_trigger_usd numeric(24,10);

-- Owner-only RPC: both NULL resets to the server's canonical 0.75% / 1.25%
-- model defaults. Otherwise the stop must be 0.25%-3% below cost basis,
-- target 0.25%-10% above cost basis. A recent mark is mandatory.
create or replace function public.veto_paper_lab_position_levels(
 p_run_id uuid, p_stop_price numeric, p_target_price numeric,
 p_expected_qty numeric, p_expected_basis numeric
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid := (select auth.uid());
 r veto.paper_lab_runs%rowtype;
 v_entry numeric;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_run_id is null then raise exception 'PAPER_RUN_REQUIRED'; end if;
 select * into r from veto.paper_lab_runs
   where id=p_run_id and owner_user_id=v_uid for update;
 if r.id is null then raise exception 'PAPER_POSITION_NOT_FOUND';end if;
 if r.status <> 'RUNNING' or r.qty<=0 or r.basis_usd<=0
   then raise exception 'PAPER_POSITION_NOT_ACTIVE';end if;
 if p_expected_qty is null or p_expected_basis is null or
   abs(p_expected_qty-r.qty)>0.00000001 or
   abs(p_expected_basis-r.basis_usd)>0.01 then
     raise exception 'POSITION_CHANGED_REFRESH_REQUIRED';
 end if;
 if r.last_tick_at is null or r.last_tick_at < clock_timestamp()-interval '3 minutes'
    or r.last_tick_at > clock_timestamp()+interval '5 seconds'
    then raise exception 'STALE_PAPER_MARK';end if;
 v_entry:=r.basis_usd/r.qty;
 if (p_stop_price is null) <> (p_target_price is null)
   then raise exception 'LEVELS_BOTH_OR_RESET';end if;
 if p_stop_price is not null then
   if p_stop_price<=0 or p_target_price<=0
    or p_stop_price < v_entry*0.97 or p_stop_price>v_entry*0.9975
    or p_target_price < v_entry*1.0025 or p_target_price>v_entry*1.10
    then raise exception 'LEVELS_OUTSIDE_BOUNDED_PAPER_RISK';end if;
 end if;
 update veto.paper_lab_runs
 set stop_trigger_usd=p_stop_price,target_trigger_usd=p_target_price,
     updated_at=clock_timestamp() where id=r.id;
 return jsonb_build_object('id',r.id,
   'stop_trigger',p_stop_price,'target_trigger',p_target_price,
   'mode',case when p_stop_price is null then 'DEFAULT' else 'CUSTOM' end);
end $$;
revoke all on function public.veto_paper_lab_position_levels(uuid,numeric,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_position_levels(uuid,numeric,numeric,numeric,numeric)
 to authenticated;

-- Existing dashboard remains owner-scoped; add only saved virtual exit limits.
create or replace function public.veto_paper_lab_dashboard()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid := (select auth.uid());
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 return jsonb_build_object(
 'runs',coalesce((
  select jsonb_agg(jsonb_build_object(
    'id',r.id,'symbol',r.symbol,'strategy',r.strategy,'status',r.status,
    'initial',r.initial_usd,'cash',r.cash_usd,'qty',r.qty,'basis',r.basis_usd,
    'realized',r.realized_pnl_usd,'fees',r.fees_usd,'high_water',r.high_water_usd,
    'last_price',r.last_price,'last_tick',r.last_tick_at,'last_fill',r.last_fill_at,
    'stop_trigger',r.stop_trigger_usd,'target_trigger',r.target_trigger_usd,
    'equity',case when r.qty=0 then r.cash_usd
      when r.last_tick_at>now()-interval '3 minutes' then r.cash_usd+r.qty*r.last_price
      else null end,
    'marks',coalesce((select jsonb_agg(to_jsonb(x) order by x.slot)
      from (select m.slot,m.price,m.equity_usd,m.decision,m.reason
        from veto.paper_lab_marks m where m.run_id=r.id
        order by m.slot desc limit 240) x),'[]'::jsonb),
    'fills',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (select f.id,f.created_at,f.side,f.symbol,f.strategy,f.reason,f.reference_price,
        f.modeled_price,f.qty,f.notional_usd,f.fee_usd,f.realized_pnl_delta
        from veto.paper_lab_fills f where f.run_id=r.id
        order by f.created_at desc limit 100) x),'[]'::jsonb)
  ) order by r.created_at desc) from veto.paper_lab_runs r where r.owner_user_id=v_uid
 ),'[]'::jsonb));
end $$;

revoke all on function public.veto_paper_lab_dashboard() from public,anon;
grant execute on function public.veto_paper_lab_dashboard() to authenticated;

-- Existing paper-only tick and same-minute L2 buy risk gate unchanged except
-- the server honors bounded user model triggers and resets them at closing.
create or replace function public.veto_paper_lab_worker_tick(
 p_run_id uuid,p_price numeric,p_volume_24h numeric,p_funding numeric
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r veto.paper_lab_runs%rowtype;
 v_now timestamptz:=clock_timestamp(); v_slot timestamptz:=date_trunc('minute',v_now);
 v_n int; v_fast numeric; v_slow numeric; v_prev numeric; v_hi numeric;
 v_dec text:='WAIT'; v_reason text:='WARMUP'; v_equity numeric;
 v_notional numeric; v_fee numeric; v_fill numeric; v_qty numeric; v_delta numeric;
 v_daily_count integer;
begin
 if p_run_id is null or p_price is null or p_price<=0 or p_price>100000000 or
 p_volume_24h is null or p_volume_24h<0 or
 p_funding is null or abs(p_funding)>1 then raise exception 'BAD_OBSERVED_MARK';end if;
 select * into r from veto.paper_lab_runs where id=p_run_id for update;
 if r.id is null or r.status<>'RUNNING' then return jsonb_build_object('status','INACTIVE'); end if;
 if r.last_tick_at>=v_slot then return jsonb_build_object('status','DUPLICATE'); end if;
 v_equity:=r.cash_usd+r.qty*p_price;
 if v_equity<=0 then
   update veto.paper_lab_runs set status='HALTED',updated_at=v_now where id=r.id;
   return jsonb_build_object('status','HALTED','reason','ZERO_EQUITY');
 end if;
 -- Latest 11 immutable prior source observations + current server observation.
 select count(*), avg(price) filter(where rn<=3),avg(price),
   max(price) filter(where rn<=11),
   max(price) filter(where rn=1)
 into v_n,v_fast,v_slow,v_hi,v_prev
 from (select price,row_number() over(order by slot desc) rn
      from veto.paper_lab_marks where run_id=r.id order by slot desc limit 11) z;
 if v_n>=11 then
  v_fast:=(coalesce(v_fast,0)*3+p_price)/4;
  v_slow:=(v_slow*11+p_price)/12;
 end if;
 if r.high_water_usd>0 and v_equity<r.high_water_usd*0.95 then
   v_reason:='MAX_DRAWDOWN_HALT';
   update veto.paper_lab_runs set status='HALTED',updated_at=v_now where id=r.id;
 elsif r.last_fill_at is not null and v_now-r.last_fill_at<interval '90 seconds' then
   v_reason:='COOLDOWN_90_SECONDS';
 elsif r.qty>0 then
   if p_price <= coalesce(r.stop_trigger_usd,(r.basis_usd/r.qty)*0.9925) then v_dec:='CLOSE';v_reason:='STOP_LOSS';
   elsif p_price >= coalesce(r.target_trigger_usd,(r.basis_usd/r.qty)*1.0125) then v_dec:='CLOSE';v_reason:='TAKE_PROFIT';
   elsif r.strategy='MOMENTUM' and v_n>=11 and v_fast<v_slow*0.9998 then v_dec:='CLOSE';v_reason:='MOMENTUM_REVERSAL';
   elsif r.strategy='MEAN_REVERSION' and v_n>=11 and p_price>v_slow*1.0003 then v_dec:='CLOSE';v_reason:='REVERSION_EXIT';
   elsif r.strategy='BREAKOUT' and v_n>=11 and p_price<v_fast*0.9998 then v_dec:='CLOSE';v_reason:='BREAKOUT_INVALIDATED';
   else v_reason:='HOLD_POSITION';end if;
 elsif p_volume_24h < 5000000 or abs(p_funding)>0.003 then
   v_reason:='ENTRY_VOLUME_OR_FUNDING_VETO';
 elsif v_n>=11 then
   if r.strategy='MOMENTUM' and v_fast>v_slow*1.00016 and p_price>v_prev then v_dec:='BUY';v_reason:='MOMENTUM_4_12';
   elsif r.strategy='MEAN_REVERSION' and p_price<v_slow*0.99915 and p_price>v_prev then v_dec:='BUY';v_reason:='MEAN_BOUNCE';
   elsif r.strategy='BREAKOUT' and p_price>v_hi*1.00014 then v_dec:='BUY';v_reason:='BREAKOUT_12';
   else v_reason:='NO_CONFIRMED_SIGNAL';end if;
 end if;
 if v_dec='BUY' then
   -- Hard fail-closed entry preflight. No fresh, owner-linked L2 proof -> no BUY.
   if not exists (select 1 from veto.paper_lab_l2_evidence e
      where e.run_id=r.id and e.slot=v_slot and e.symbol=r.symbol
      and e.eligible and e.observed_at>=v_now-interval '30 seconds'
      and e.observed_at<=v_now+interval '5 seconds') then
     v_dec:='BLOCKED';v_reason:='ENTRY_L2_UNVERIFIED';
   else
   select count(*) into v_daily_count from veto.paper_lab_fills
     where run_id=r.id and created_at>=date_trunc('day',v_now);
   if v_daily_count>=12 then v_dec:='BLOCKED';v_reason:='MAX_12_FILLS_PER_DAY';
   else
     v_notional:=least(r.cash_usd/1.001, v_equity*0.19);
     v_fee:=v_notional*0.001;v_fill:=p_price*1.0005;
     if v_notional<1 or v_notional+v_fee>r.cash_usd or
       r.qty*p_price+v_notional>v_equity*0.25 then v_dec:='BLOCKED';v_reason:='RISK_LIMIT';
     else
       v_qty:=v_notional/v_fill;
       update veto.paper_lab_runs set cash_usd=cash_usd-v_notional-v_fee,
        qty=qty+v_qty,basis_usd=basis_usd+v_notional+v_fee,fees_usd=fees_usd+v_fee,
        stop_trigger_usd=null,target_trigger_usd=null,
        last_fill_at=v_now,updated_at=v_now where id=r.id;
       insert into veto.paper_lab_fills(run_id,slot,side,symbol,strategy,reason,reference_price,
         modeled_price,qty,notional_usd,fee_usd,cash_after_usd)
        values(r.id,v_slot,'BUY',r.symbol,r.strategy,v_reason,p_price,v_fill,v_qty,
          v_notional,v_fee,r.cash_usd-v_notional-v_fee);
       v_equity:=v_equity-v_fee-v_qty*(v_fill-p_price);
     end if;
   end if;
   end if;
 elsif v_dec='CLOSE' then
   v_qty:=r.qty;v_fill:=p_price*0.9995;v_notional:=v_qty*v_fill;v_fee:=v_notional*0.001;
   v_delta:=v_notional-v_fee-r.basis_usd;
   update veto.paper_lab_runs set cash_usd=cash_usd+v_notional-v_fee,
     qty=0,basis_usd=0,fees_usd=fees_usd+v_fee,
     stop_trigger_usd=null,target_trigger_usd=null,
     realized_pnl_usd=realized_pnl_usd+v_delta,
     last_fill_at=v_now,updated_at=v_now where id=r.id;
   insert into veto.paper_lab_fills(run_id,slot,side,symbol,strategy,reason,reference_price,
      modeled_price,qty,notional_usd,fee_usd,cash_after_usd,realized_pnl_delta)
    values(r.id,v_slot,'CLOSE',r.symbol,r.strategy,v_reason,p_price,v_fill,v_qty,
      v_notional,v_fee,r.cash_usd+v_notional-v_fee,v_delta);
   v_equity:=r.cash_usd+v_notional-v_fee;
 end if;
 insert into veto.paper_lab_marks(run_id,slot,price,volume_24h,funding,decision,reason,equity_usd)
   values(r.id,v_slot,p_price,p_volume_24h,p_funding,v_dec,v_reason,v_equity)
   on conflict(run_id,slot) do nothing;
 update veto.paper_lab_runs set last_tick_at=v_now,last_price=p_price,
   high_water_usd=greatest(high_water_usd,v_equity),updated_at=v_now where id=r.id;
 return jsonb_build_object('status','RECORDED','decision',v_dec,'reason',v_reason);
end $$;


revoke all on function public.veto_paper_lab_worker_tick(uuid,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_tick(uuid,numeric,numeric,numeric)
 to service_role;
