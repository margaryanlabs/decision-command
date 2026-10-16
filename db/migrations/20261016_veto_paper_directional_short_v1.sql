-- PAPER-ONLY DIRECTIONAL RESEARCH v1. No exchange clients, credentials or real order authority.
-- Existing LONG experiments and fills retain their meaning and identifiers.
-- Note: 1x isolated *modeled* collateral, not a claim of exchange liquidation parity.
alter table veto.paper_lab_runs
 add column if not exists engine_version text not null default 'LEGACY'
   check(engine_version in ('LEGACY','DIRECTIONAL_V2')),
 add column if not exists direction_mode text not null default 'LONG_ONLY'
   check(direction_mode in ('LONG_ONLY','SHORT_ONLY','AUTO')),
 add column if not exists position_side text not null default 'FLAT'
   check(position_side in ('FLAT','LONG','SHORT')),
 add column if not exists short_margin_usd numeric(20,6) not null default 0
   check(short_margin_usd>=0),
 add column if not exists short_entry_fee_usd numeric(20,6) not null default 0
   check(short_entry_fee_usd>=0),
 add column if not exists funding_usd numeric(20,6) not null default 0;
-- Existing long exposure must be explicitly identified, no price or P&L rewrite.
update veto.paper_lab_runs set position_side='LONG' where qty>0 and position_side='FLAT';

-- The unchanged legacy tick never wrote position_side. Keep this metadata
-- synchronized without changing its quantities, cash, signals or transactions.
create or replace function veto.paper_lab_legacy_side_metadata()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.engine_version='LEGACY' then
   new.position_side:=case when new.qty>0 then 'LONG' else 'FLAT' end;
 end if;
 return new;
end $$;
drop trigger if exists paper_lab_legacy_side_sync on veto.paper_lab_runs;
create trigger paper_lab_legacy_side_sync
 before insert or update of qty on veto.paper_lab_runs
 for each row execute function veto.paper_lab_legacy_side_metadata();

-- Existing forward proof compares BUY -> CLOSE. Until a new, independently
-- validated SHORT proof protocol ships, refuse misleading directional locks.
create or replace function veto.paper_forward_direction_guard()
returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(
   select 1 from veto.paper_lab_runs r
   where r.id=new.run_id and r.direction_mode='LONG_ONLY'
 ) then raise exception 'FORWARD_SHORT_NOT_YET_VALIDATED';end if;
 return new;
end $$;
drop trigger if exists paper_forward_guard_direction on veto.paper_forward_studies;
create trigger paper_forward_guard_direction
 before insert on veto.paper_forward_studies
 for each row execute function veto.paper_forward_direction_guard();

alter table veto.paper_lab_fills drop constraint if exists paper_lab_fills_side_check;
alter table veto.paper_lab_fills add constraint paper_lab_fills_side_check
 check(side in ('BUY','CLOSE','SELL_SHORT','BUY_TO_COVER'));
alter table veto.paper_lab_marks drop constraint if exists paper_lab_marks_decision_check;
alter table veto.paper_lab_marks add constraint paper_lab_marks_decision_check
 check(decision in ('BUY','CLOSE','SELL_SHORT','BUY_TO_COVER','WAIT','BLOCKED'));
alter table veto.paper_lab_l2_evidence add column if not exists entry_side text not null default 'BUY'
 check(entry_side in ('BUY','SELL_SHORT','BOTH'));

-- A versioned owner-only START API. Direction cannot be silently flipped on an
-- existing strategy; a forward study's historical assumptions remain stable.
create or replace function public.veto_paper_lab_control_directional(
 p_symbol text,p_strategy text,p_action text,p_initial_usd numeric,p_direction text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid := (select auth.uid());
 v_symbol text:=upper(trim(p_symbol));v_strategy text:=upper(trim(p_strategy));
 v_action text:=upper(trim(p_action));v_mode text:=upper(trim(p_direction));
 r veto.paper_lab_runs%rowtype;v_count int;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 if v_symbol not in ('BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','SUI','AAVE')
  or v_strategy not in ('MOMENTUM','MEAN_REVERSION','BREAKOUT')
  or v_action not in ('START','PAUSE')
  or v_mode not in ('LONG_ONLY','SHORT_ONLY','AUTO') then
   raise exception 'INVALID_PAPER_DIRECTION_REQUEST';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
 select * into r from veto.paper_lab_runs
   where owner_user_id=v_uid and symbol=v_symbol and strategy=v_strategy for update;
 if v_action='START' then
   if r.id is null then
     if p_initial_usd not in (100,1000,10000,100000,1000000)
      then raise exception 'INVALID_INITIAL_USD';end if;
     select count(*) into v_count from veto.paper_lab_runs
       where owner_user_id=v_uid and status='RUNNING';
     if v_count>=3 then raise exception 'MAX_THREE_CONCURRENT_PAPER_AGENTS';end if;
     insert into veto.paper_lab_runs(owner_user_id,symbol,strategy,status,initial_usd,
         cash_usd,high_water_usd,direction_mode,engine_version)
       values(v_uid,v_symbol,v_strategy,'RUNNING',p_initial_usd,
         p_initial_usd,p_initial_usd,v_mode,'DIRECTIONAL_V2') returning * into r;
   else
     if r.status='HALTED' then raise exception 'RISK_HALT_REQUIRES_REVIEW';end if;
     if r.engine_version='LEGACY' and r.direction_mode<>v_mode then
       raise exception 'LEGACY_PAPER_REQUIRES_NEW_EXPERIMENT';end if;
     if r.direction_mode<>v_mode then
       -- Mode may change only on a paused and completely unobserved run.
       if r.status<>'PAUSED' or r.qty<>0
         or exists(select 1 from veto.paper_lab_fills f where f.run_id=r.id)
         or exists(select 1 from veto.paper_lab_marks m where m.run_id=r.id)
         then raise exception 'PAPER_DIRECTION_LOCKED';end if;
       update veto.paper_lab_runs set direction_mode=v_mode,updated_at=now()
         where id=r.id returning * into r;
     end if;
     if r.status<>'RUNNING' then
       select count(*) into v_count from veto.paper_lab_runs
         where owner_user_id=v_uid and status='RUNNING';
       if v_count>=3 then raise exception 'MAX_THREE_CONCURRENT_PAPER_AGENTS';end if;
       update veto.paper_lab_runs set status='RUNNING',updated_at=now()
         where id=r.id returning * into r;
     end if;
   end if;
 else
   if r.id is null then raise exception 'PAPER_AGENT_NOT_FOUND';end if;
   if r.status='HALTED' then raise exception 'RISK_HALT_REQUIRES_REVIEW';end if;
   update veto.paper_lab_runs set status='PAUSED',updated_at=now()
     where id=r.id returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'status',r.status,'symbol',r.symbol,
   'strategy',r.strategy,'direction_mode',r.direction_mode);
end $$;
revoke all on function public.veto_paper_lab_control_directional(text,text,text,numeric,text)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_control_directional(text,text,text,numeric,text)
 to authenticated;

-- Owner-locked virtual short stops/take-profit in reverse price direction.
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
   if p_stop_price<=0 or p_target_price<=0 then
     raise exception 'LEVELS_OUTSIDE_BOUNDED_PAPER_RISK';end if;
   if r.position_side='SHORT' then
     if p_stop_price<v_entry*1.0025 or p_stop_price>v_entry*1.03
       or p_target_price<v_entry*0.90 or p_target_price>v_entry*0.9975
       then raise exception 'LEVELS_OUTSIDE_BOUNDED_PAPER_RISK';end if;
   elsif p_stop_price<v_entry*0.97 or p_stop_price>v_entry*0.9975
       or p_target_price<v_entry*1.0025 or p_target_price>v_entry*1.10 then
       raise exception 'LEVELS_OUTSIDE_BOUNDED_PAPER_RISK';end if;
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


-- Directional L2 evidence: bid depth for shorts, ask depth for longs;
-- AUTO is conservative: both sides must pass before any order entry.
create or replace function public.veto_paper_lab_worker_l2_gate_v2(
 p_run_id uuid,p_symbol text,p_reference_price numeric,p_observed_ms bigint,
 p_bid numeric,p_ask numeric,p_requested_usd numeric,p_coverage_pct numeric,
 p_impact_bps numeric,p_entry_side text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r veto.paper_lab_runs%rowtype;
 v_now timestamptz:=clock_timestamp();v_slot timestamptz:=date_trunc('minute',v_now);
 v_at timestamptz;v_spread numeric;v_expected numeric;v_ok boolean:=false;
 v_reason text:='BAD_L2_EVIDENCE';
begin
 select * into r from veto.paper_lab_runs where id=p_run_id for update;
 if r.id is null or r.status<>'RUNNING' then
   return jsonb_build_object('eligible',false,'reason','INACTIVE');end if;
 -- The worker must prove that the entry preflight applies to the same
 -- immutable paper direction and that no existing position can be added to.
 -- Otherwise a stale/incorrect service-role caller could stamp the wrong side.
 if r.engine_version<>'DIRECTIONAL_V2' or r.qty<>0
    or r.position_side<>'FLAT'
    or (r.direction_mode='LONG_ONLY' and p_entry_side<>'BUY')
    or (r.direction_mode='SHORT_ONLY' and p_entry_side<>'SELL_SHORT')
    or (r.direction_mode='AUTO' and p_entry_side<>'BOTH') then
   return jsonb_build_object('eligible',false,'reason','PAPER_L2_DIRECTION_MISMATCH');
 end if;
 if p_entry_side not in ('BUY','SELL_SHORT','BOTH') or p_entry_side is null
    or p_symbol is distinct from r.symbol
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
  bid,ask,requested_usd,spread_bps,coverage_pct,modeled_impact_bps,eligible,reason,entry_side)
 values(r.id,v_slot,r.symbol,v_at,p_reference_price,p_bid,p_ask,p_requested_usd,
  v_spread,p_coverage_pct,p_impact_bps,v_ok,v_reason,p_entry_side)
 on conflict(run_id,slot) do update set
  observed_at=excluded.observed_at, evaluated_at=clock_timestamp(),
  reference_price=excluded.reference_price,bid=excluded.bid,ask=excluded.ask,
  requested_usd=excluded.requested_usd,spread_bps=excluded.spread_bps,
  coverage_pct=excluded.coverage_pct,modeled_impact_bps=excluded.modeled_impact_bps,
  eligible=excluded.eligible,reason=excluded.reason,entry_side=excluded.entry_side;
 return jsonb_build_object('eligible',v_ok,'reason',v_reason);
end $$;
revoke all on function public.veto_paper_lab_worker_l2_gate_v2(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric,text)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_l2_gate_v2(uuid,text,numeric,bigint,numeric,numeric,numeric,numeric,numeric,text)
 to service_role;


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
    'direction_mode',r.direction_mode,'engine_version',r.engine_version,
    'position_side',r.position_side,
    'short_margin',r.short_margin_usd,'funding_usd',r.funding_usd,
    'equity',case when r.qty=0 then r.cash_usd
      when r.last_tick_at>now()-interval '3 minutes' and r.position_side='SHORT'
       then greatest(0,r.cash_usd+r.short_margin_usd+r.basis_usd-r.qty*r.last_price)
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



-- Return all necessary state only to trusted server worker.
create or replace function public.veto_paper_lab_worker_list()
returns jsonb language sql security definer set search_path=''
as $$ select coalesce(jsonb_agg(jsonb_build_object(
  'id',id,'symbol',symbol,'cash',cash_usd,'qty',qty,
  'basis',basis_usd,'margin',short_margin_usd,'position_side',position_side,
  'direction_mode',direction_mode,'engine_version',engine_version)),'[]'::jsonb)
 from (select id,symbol,cash_usd,qty,basis_usd,short_margin_usd,position_side,
   direction_mode,engine_version from veto.paper_lab_runs where status='RUNNING'
   order by created_at asc limit 30) r $$;
revoke all on function public.veto_paper_lab_worker_list() from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_list() to service_role;

create or replace function public.veto_paper_lab_worker_tick_directional(
 p_run_id uuid,p_price numeric,p_volume_24h numeric,p_funding numeric
) returns jsonb language plpgsql security definer set search_path='' as $$
declare r veto.paper_lab_runs%rowtype;
 v_now timestamptz:=clock_timestamp(); v_slot timestamptz:=date_trunc('minute',v_now);
 v_n int;v_fast numeric;v_slow numeric;v_prev numeric;v_hi numeric;v_lo numeric;
 v_dec text:='WAIT';v_reason text:='WARMUP';v_equity numeric;
 v_notional numeric;v_fee numeric;v_fill numeric;v_qty numeric;v_delta numeric;
 v_daily_count integer;v_halt boolean:=false;
 v_funding_delta numeric:=0;v_secs numeric:=0;
begin
 if p_run_id is null or p_price is null or p_price<=0 or p_price>100000000
   or p_volume_24h is null or p_volume_24h<0 or
   p_funding is null or abs(p_funding)>1 then raise exception 'BAD_OBSERVED_MARK';end if;
 select * into r from veto.paper_lab_runs where id=p_run_id for update;
 if r.id is null or r.status<>'RUNNING' then return jsonb_build_object('status','INACTIVE');end if;
 if r.engine_version<>'DIRECTIONAL_V2' then raise exception 'ENGINE_VERSION_MISMATCH';end if;
 if r.last_tick_at>=v_slot then return jsonb_build_object('status','DUPLICATE');end if;
 if r.qty>0 and r.position_side='FLAT' then raise exception 'BAD_PAPER_POSITION_SIDE';end if;
 if r.qty=0 and r.position_side<>'FLAT' then raise exception 'BAD_PAPER_FLAT_STATE';end if;
 -- Only one observed minute of funding accrues, never invent gaps or backfill.
 if r.qty>0 and r.last_tick_at is not null
   and r.last_tick_at>=v_now-interval '3 minutes' then
   v_secs:=least(60,greatest(0,extract(epoch from (v_now-r.last_tick_at))));
   v_funding_delta:=case when r.position_side='SHORT' then 1 else -1 end
     * r.qty*p_price*p_funding*v_secs/3600;
   if r.cash_usd+v_funding_delta<0 then
     -- Never leave an open short silently running after unaffordable funding.
     -- Charge available simulated cash, close at observed price and halt.
     v_funding_delta:=-r.cash_usd;
     v_halt:=true;v_reason:='FUNDING_CASH_EXHAUSTED';
   end if;
   r.cash_usd:=r.cash_usd+v_funding_delta;
 end if;
 v_equity:=case when r.position_side='SHORT' then
   r.cash_usd+r.short_margin_usd+r.basis_usd-r.qty*p_price
   else r.cash_usd+r.qty*p_price end;
 if v_equity<=0 then
   v_halt:=true;v_reason:='INSOLVENCY_EXIT';
 end if;
 select count(*),avg(price) filter(where rn<=3),avg(price),
   max(price) filter(where rn<=11),min(price) filter(where rn<=11),
   max(price) filter(where rn=1)
 into v_n,v_fast,v_slow,v_hi,v_lo,v_prev
 from (select price,row_number() over(order by slot desc) rn
       from veto.paper_lab_marks where run_id=r.id order by slot desc limit 11) z;
 if v_n>=11 then
   v_fast:=(coalesce(v_fast,0)*3+p_price)/4;
   v_slow:=(v_slow*11+p_price)/12;
 end if;
 -- Max-drawdown and stop exits precede cooldown: risk exits are never blocked.
 if v_halt then
   v_dec:=case when r.qty=0 then 'BLOCKED'
     when r.position_side='SHORT' then 'BUY_TO_COVER' else 'CLOSE' end;
 elsif r.high_water_usd>0 and v_equity<r.high_water_usd*0.95 then
   v_halt:=true;v_reason:='MAX_DRAWDOWN_EXIT';
   if r.qty>0 then
     v_dec:=case when r.position_side='SHORT' then 'BUY_TO_COVER' else 'CLOSE' end;
   end if;
 elsif r.qty>0 then
   if r.position_side='SHORT' then
     if p_price>=coalesce(r.stop_trigger_usd,(r.basis_usd/r.qty)*1.0075)
       then v_dec:='BUY_TO_COVER';v_reason:='STOP_LOSS';
     elsif p_price<=coalesce(r.target_trigger_usd,(r.basis_usd/r.qty)*0.9875)
       then v_dec:='BUY_TO_COVER';v_reason:='TAKE_PROFIT';
     elsif r.strategy='MOMENTUM' and v_n>=11 and v_fast>v_slow*1.0002
       then v_dec:='BUY_TO_COVER';v_reason:='SHORT_MOMENTUM_REVERSAL';
     elsif r.strategy='MEAN_REVERSION' and v_n>=11 and p_price<v_slow*0.9997
       then v_dec:='BUY_TO_COVER';v_reason:='SHORT_REVERSION_EXIT';
     elsif r.strategy='BREAKOUT' and v_n>=11 and p_price>v_fast*1.0002
       then v_dec:='BUY_TO_COVER';v_reason:='SHORT_BREAKOUT_INVALIDATED';
     else v_reason:='HOLD_SHORT';end if;
   else
     if p_price<=coalesce(r.stop_trigger_usd,(r.basis_usd/r.qty)*0.9925)
       then v_dec:='CLOSE';v_reason:='STOP_LOSS';
     elsif p_price>=coalesce(r.target_trigger_usd,(r.basis_usd/r.qty)*1.0125)
       then v_dec:='CLOSE';v_reason:='TAKE_PROFIT';
     elsif r.strategy='MOMENTUM' and v_n>=11 and v_fast<v_slow*0.9998
       then v_dec:='CLOSE';v_reason:='MOMENTUM_REVERSAL';
     elsif r.strategy='MEAN_REVERSION' and v_n>=11 and p_price>v_slow*1.0003
       then v_dec:='CLOSE';v_reason:='REVERSION_EXIT';
     elsif r.strategy='BREAKOUT' and v_n>=11 and p_price<v_fast*0.9998
       then v_dec:='CLOSE';v_reason:='BREAKOUT_INVALIDATED';
     else v_reason:='HOLD_POSITION';end if;
   end if;
 elsif r.last_fill_at is not null and v_now-r.last_fill_at<interval '90 seconds' then
   v_reason:='COOLDOWN_90_SECONDS';
 elsif p_volume_24h<5000000 or abs(p_funding)>0.003 then
   v_reason:='ENTRY_VOLUME_OR_FUNDING_VETO';
 elsif v_n>=11 then
   if r.direction_mode<>'SHORT_ONLY' then
     if r.strategy='MOMENTUM' and v_fast>v_slow*1.00016 and p_price>v_prev
       then v_dec:='BUY';v_reason:='MOMENTUM_4_12';
     elsif r.strategy='MEAN_REVERSION' and p_price<v_slow*0.99915 and p_price>v_prev
       then v_dec:='BUY';v_reason:='MEAN_BOUNCE';
     elsif r.strategy='BREAKOUT' and p_price>v_hi*1.00014
       then v_dec:='BUY';v_reason:='BREAKOUT_12';
     end if;
   end if;
   if v_dec='WAIT' and r.direction_mode<>'LONG_ONLY' then
     if r.strategy='MOMENTUM' and v_fast<v_slow*0.99984 and p_price<v_prev
       then v_dec:='SELL_SHORT';v_reason:='SHORT_MOMENTUM_4_12';
     elsif r.strategy='MEAN_REVERSION' and p_price>v_slow*1.00085 and p_price<v_prev
       then v_dec:='SELL_SHORT';v_reason:='SHORT_MEAN_FADE';
     elsif r.strategy='BREAKOUT' and p_price<v_lo*0.99986
       then v_dec:='SELL_SHORT';v_reason:='SHORT_BREAKDOWN_12';
     end if;
   end if;
   if v_dec='WAIT' then v_reason:='NO_CONFIRMED_SIGNAL';end if;
 end if;
 if v_dec in ('BUY','SELL_SHORT') then
   if not exists (select 1 from veto.paper_lab_l2_evidence e
     where e.run_id=r.id and e.slot=v_slot and e.symbol=r.symbol
       and e.entry_side in (v_dec,'BOTH') and e.eligible
       and e.observed_at>=v_now-interval '30 seconds'
       and e.observed_at<=v_now+interval '5 seconds') then
     v_dec:='BLOCKED';v_reason:='ENTRY_L2_UNVERIFIED';
   else
     select count(*) into v_daily_count from veto.paper_lab_fills
       where run_id=r.id and created_at>=date_trunc('day',v_now);
     if v_daily_count>=12 then v_dec:='BLOCKED';v_reason:='MAX_12_FILLS_PER_DAY';
     else
       -- 1x isolated, <=19% initial exposure and <=25% total, all paper.
       v_notional:=least(r.cash_usd/1.001,v_equity*0.19);
       v_fee:=v_notional*0.001;
       v_fill:=p_price*case when v_dec='BUY' then 1.0005 else 0.9995 end;
       if v_notional<1 or v_notional+v_fee>r.cash_usd or
         r.qty<>0 or v_notional>v_equity*0.25
         then v_dec:='BLOCKED';v_reason:='RISK_LIMIT';
       else
         v_qty:=v_notional/v_fill;
         if v_dec='BUY' then
           update veto.paper_lab_runs set cash_usd=r.cash_usd-v_notional-v_fee,
             qty=v_qty,basis_usd=v_notional+v_fee,fees_usd=fees_usd+v_fee,
             position_side='LONG',short_margin_usd=0,short_entry_fee_usd=0,
             stop_trigger_usd=null,target_trigger_usd=null,
             funding_usd=funding_usd+v_funding_delta,
             last_fill_at=v_now,updated_at=v_now where id=r.id;
           v_equity:=r.cash_usd-v_notional-v_fee+v_qty*p_price;
         else
           update veto.paper_lab_runs set cash_usd=r.cash_usd-v_notional-v_fee,
             qty=v_qty,basis_usd=v_notional,fees_usd=fees_usd+v_fee,
             position_side='SHORT',short_margin_usd=v_notional,short_entry_fee_usd=v_fee,
             stop_trigger_usd=null,target_trigger_usd=null,
             funding_usd=funding_usd+v_funding_delta,
             last_fill_at=v_now,updated_at=v_now where id=r.id;
           v_equity:=r.cash_usd-v_fee+v_notional-v_qty*p_price;
         end if;
         insert into veto.paper_lab_fills(run_id,slot,side,symbol,strategy,reason,
           reference_price,modeled_price,qty,notional_usd,fee_usd,cash_after_usd)
         values(r.id,v_slot,v_dec,r.symbol,r.strategy,v_reason,p_price,v_fill,v_qty,
           v_notional,v_fee,r.cash_usd-v_notional-v_fee);
       end if;
     end if;
   end if;
 elsif v_dec in ('CLOSE','BUY_TO_COVER') then
   v_qty:=r.qty;
   v_fill:=p_price*case when v_dec='BUY_TO_COVER' then 1.0005 else 0.9995 end;
   v_notional:=v_qty*v_fill;v_fee:=v_notional*0.001;
   if v_dec='BUY_TO_COVER' then
     v_delta:=r.basis_usd-v_notional-v_fee-r.short_entry_fee_usd;
     -- Margin unlocked on exit; short sale proceeds never counted as cash.
     v_equity:=r.cash_usd+r.short_margin_usd+r.basis_usd-v_notional-v_fee;
   else
     v_delta:=v_notional-v_fee-r.basis_usd;
     v_equity:=r.cash_usd+v_notional-v_fee;
   end if;
   update veto.paper_lab_runs set cash_usd=greatest(0,v_equity),
      qty=0,basis_usd=0,fees_usd=fees_usd+v_fee,
      realized_pnl_usd=realized_pnl_usd+v_delta,
      position_side='FLAT',short_margin_usd=0,short_entry_fee_usd=0,
      stop_trigger_usd=null,target_trigger_usd=null,
      funding_usd=funding_usd+v_funding_delta,
      last_fill_at=v_now,updated_at=v_now where id=r.id;
   insert into veto.paper_lab_fills(run_id,slot,side,symbol,strategy,reason,
     reference_price,modeled_price,qty,notional_usd,fee_usd,cash_after_usd,realized_pnl_delta)
   values(r.id,v_slot,v_dec,r.symbol,r.strategy,v_reason,p_price,v_fill,v_qty,
     v_notional,v_fee,greatest(0,v_equity),v_delta);
   v_equity:=greatest(0,v_equity);
 else
   -- Funding is an observed-minute transfer of *virtual* cash only.
   if v_funding_delta<>0 then
     update veto.paper_lab_runs set cash_usd=r.cash_usd,
       funding_usd=funding_usd+v_funding_delta,updated_at=v_now where id=r.id;
   end if;
 end if;
 insert into veto.paper_lab_marks(run_id,slot,price,volume_24h,funding,decision,reason,equity_usd)
   values(r.id,v_slot,p_price,p_volume_24h,p_funding,v_dec,v_reason,greatest(0,v_equity))
   on conflict(run_id,slot) do nothing;
 update veto.paper_lab_runs set last_tick_at=v_now,last_price=p_price,
   status=case when v_halt then 'HALTED' else status end,
   high_water_usd=greatest(high_water_usd,v_equity),updated_at=v_now
   where id=r.id;
 return jsonb_build_object('status',case when v_halt then 'HALTED' else 'RECORDED' end,
   'decision',v_dec,'reason',v_reason,'mode','PAPER_ONLY');
end $$;
revoke all on function public.veto_paper_lab_worker_tick_directional(uuid,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_tick_directional(uuid,numeric,numeric,numeric)
 to service_role;


-- Read-only comparison with existing, separately governed autonomy decisions.
-- This deliberately does not authorize paper or live execution: the engines
-- are not yet the same, and a stale WAIT is not a tradable directive.
create or replace function public.veto_paper_lab_governance_status(p_run_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid := (select auth.uid());
 r veto.paper_lab_runs%rowtype;
 v_at timestamptz;v_state text;v_direction text;v_mode text;v_reason text;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 select * into r from veto.paper_lab_runs x
  where x.id=p_run_id and x.owner_user_id=v_uid;
 if not found then raise exception 'PAPER_RUN_NOT_OWNED';end if;
 select c.created_at,c.final_state,c.direction,c.mode,
   coalesce(c.reasons[1],'NO_REASON')
 into v_at,v_state,v_direction,v_mode,v_reason
 from veto.bot_autonomy_cycles c
 join veto.paper_portfolios p on p.paper_portfolio_id=c.paper_portfolio_id
 where p.owner_user_id=v_uid and c.symbol=r.symbol
 order by c.created_at desc limit 1;
 return jsonb_build_object(
  'run_id',r.id,'engine_version',r.engine_version,
  'parity_executable',false,'real_money_authority',false,
  'latest_governed_at',v_at,'latest_governed_state',v_state,
  'latest_governed_direction',v_direction,'latest_governed_mode',v_mode,
  'latest_governed_reason',v_reason,
  'governed_fresh',coalesce(v_at>=clock_timestamp()-interval '3 minutes'
     and v_at<=clock_timestamp()+interval '5 seconds',false),
  'status',case when v_at is null then 'NO_LINKED_GOVERNED_DECISION'
    when v_at<clock_timestamp()-interval '3 minutes' then 'STALE_GOVERNOR'
    when v_state<>'READY' then 'GOVERNOR_NOT_READY'
    else 'READ_ONLY_SIGNAL_NOT_EXECUTION_AUTHORITY' end);
end $$;
revoke all on function public.veto_paper_lab_governance_status(uuid)
 from public,anon,authenticated;
grant execute on function public.veto_paper_lab_governance_status(uuid)
 to authenticated;
