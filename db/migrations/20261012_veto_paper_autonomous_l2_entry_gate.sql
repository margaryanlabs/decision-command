-- VETO / autonomous PAPER only / L2 entry veto.
-- No exchange orders. Preserves exits when liquidity or funding changes.
-- Gate result never establishes achievable fill price or predicts future depth.
create table if not exists veto.paper_lab_l2_evidence (
  run_id uuid not null references veto.paper_lab_runs(id) on delete cascade,
  slot timestamptz not null,
  symbol text not null,
  observed_at timestamptz not null,
  evaluated_at timestamptz not null default clock_timestamp(),
  reference_price numeric(24,10) not null check(reference_price>0),
  bid numeric(24,10) not null check(bid>0),
  ask numeric(24,10) not null check(ask>bid),
  requested_usd numeric(20,6) not null check(requested_usd>=0),
  spread_bps numeric(12,5) not null check(spread_bps>=0),
  coverage_pct numeric(9,4) not null check(coverage_pct between 0 and 100),
  modeled_impact_bps numeric(12,5) not null check(modeled_impact_bps>=0),
  eligible boolean not null default false,
  reason text not null,
  primary key (run_id,slot)
);
create index if not exists paper_lab_l2_evidence_recent
  on veto.paper_lab_l2_evidence(run_id,slot desc);
alter table veto.paper_lab_l2_evidence enable row level security;
revoke all on veto.paper_lab_l2_evidence from public,anon,authenticated;

-- Service role input is a freshly fetched, validated public Hyperliquid book.
-- PostgreSQL independently recomputes limits, ignoring any caller "approved" flag.
create or replace function public.veto_paper_lab_worker_l2_gate(
 p_run_id uuid,p_symbol text,p_reference_price numeric,p_observed_ms bigint,
 p_bid numeric,p_ask numeric,p_requested_usd numeric,p_coverage_pct numeric,
 p_impact_bps numeric
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r veto.paper_lab_runs%rowtype;
 v_now timestamptz:=clock_timestamp();v_slot timestamptz:=date_trunc('minute',v_now);
 v_at timestamptz;v_spread numeric;v_expected numeric;v_ok boolean:=false;
 v_reason text:='BAD_L2_EVIDENCE';
begin
 select * into r from veto.paper_lab_runs where id=p_run_id for update;
 if r.id is null or r.status<>'RUNNING' then
   return jsonb_build_object('eligible',false,'reason','INACTIVE');end if;
 if p_symbol is distinct from r.symbol
    or p_reference_price is null or p_reference_price<=0 or p_reference_price>100000000
    or p_observed_ms is null or p_observed_ms<1
    or p_bid is null or p_bid<=0 or p_ask is null or p_ask<=p_bid
    or p_requested_usd is null or p_requested_usd<0 or p_requested_usd>1000000
    or p_coverage_pct is null or p_coverage_pct<0 or p_coverage_pct>100
    or p_impact_bps is null or p_impact_bps<0 or p_impact_bps>10000
 then return jsonb_build_object('eligible',false,'reason','BAD_L2_EVIDENCE');end if;
 v_at:=to_timestamp(p_observed_ms::numeric/1000);
 v_spread:=(p_ask-p_bid)/((p_ask+p_bid)/2)*10000;
 v_expected:=least(r.cash_usd/1.001,(r.cash_usd+r.qty*p_reference_price)*0.19);
 if v_at<v_now-interval '30 seconds' or v_at>v_now+interval '5 seconds' then
   v_reason:='L2_STALE';
 elsif abs(((p_ask+p_bid)/2)/p_reference_price-1)>0.01 then
   v_reason:='L2_MARK_DIVERGENCE';
 elsif abs(p_requested_usd-v_expected)>0.10 or p_requested_usd<1 then
   v_reason:='L2_NOTIONAL_MISMATCH';
 elsif v_spread>25 then
   v_reason:='L2_SPREAD_LIMIT';
 elsif p_coverage_pct<99.5 then
   v_reason:='L2_PARTIAL_DEPTH';
 elsif p_impact_bps>50 then
   v_reason:='L2_EXECUTION_COST_LIMIT';
 else
   v_ok:=true;v_reason:='L2_ENTRY_ELIGIBLE';
 end if;
 insert into veto.paper_lab_l2_evidence(run_id,slot,symbol,observed_at,reference_price,
  bid,ask,requested_usd,spread_bps,coverage_pct,modeled_impact_bps,eligible,reason)
 values(r.id,v_slot,r.symbol,v_at,p_reference_price,p_bid,p_ask,p_requested_usd,
  v_spread,p_coverage_pct,p_impact_bps,v_ok,v_reason)
 on conflict(run_id,slot) do update set
  observed_at=excluded.observed_at, evaluated_at=clock_timestamp(),
  reference_price=excluded.reference_price,bid=excluded.bid,ask=excluded.ask,
  requested_usd=excluded.requested_usd,spread_bps=excluded.spread_bps,
  coverage_pct=excluded.coverage_pct,modeled_impact_bps=excluded.modeled_impact_bps,
  eligible=excluded.eligible,reason=excluded.reason;
 return jsonb_build_object('eligible',v_ok,'reason',v_reason);
end $$;
revoke all on function public.veto_paper_lab_worker_l2_gate(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_l2_gate(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric)
 to service_role;

-- Previous signature unchanged. New metadata is optional in the worker list
-- (owner clients never call the service-role worker list).
create or replace function public.veto_paper_lab_worker_list()
returns jsonb language sql security definer set search_path=''
as $$ select coalesce(jsonb_agg(jsonb_build_object(
  'id',id,'symbol',symbol,'cash',cash_usd,'qty',qty)), '[]'::jsonb)
 from (select id,symbol,cash_usd,qty from veto.paper_lab_runs where status='RUNNING'
 order by created_at asc limit 30) r $$;
revoke all on function public.veto_paper_lab_worker_list() from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_list() to service_role;

create or replace function public.veto_paper_lab_l2_status()
returns jsonb language sql security definer set search_path=''
as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'run_id',a.id,'symbol',a.symbol,'slot',e.slot,'observed_at',e.observed_at,
  'spread_bps',e.spread_bps,'coverage_pct',e.coverage_pct,
  'impact_bps',e.modeled_impact_bps,'eligible',e.eligible,'reason',e.reason,
  'funding_rate',m.funding,'volume_24h',m.volume_24h,
  'latest_mark_at',m.slot
  ) order by a.created_at desc),'[]'::jsonb)
 from veto.paper_lab_runs a
 left join lateral (
    select x.* from veto.paper_lab_l2_evidence x where x.run_id=a.id
    order by x.slot desc limit 1
 ) e on true
 left join lateral (
    select x.funding,x.volume_24h,x.slot from veto.paper_lab_marks x
    where x.run_id=a.id order by x.slot desc limit 1
 ) m on true
 where a.owner_user_id=(select auth.uid())
 $$;
revoke all on function public.veto_paper_lab_l2_status() from public,anon;
grant execute on function public.veto_paper_lab_l2_status() to authenticated;

-- Replacement keeps the existing atomic paper ledger / cost assumptions;
-- only BUY now requires same-minute L2 evidence. SELL/CLOSE remain possible
-- through the original model, even if liquidity has deteriorated.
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
   if p_price <= (r.basis_usd/r.qty)*0.9925 then v_dec:='CLOSE';v_reason:='STOP_LOSS';
   elsif p_price >= (r.basis_usd/r.qty)*1.0125 then v_dec:='CLOSE';v_reason:='TAKE_PROFIT';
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
grant execute on function public.veto_paper_lab_worker_tick(uuid,numeric,numeric,numeric) to service_role;
