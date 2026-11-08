-- VETO Charts Forward Paper Agent / production-facing isolated research ledger.
-- Entries/fills are timestamped prospectively from public price observations.
-- No trading exchange API, no historical fill backdating, no guaranteed profit.

create table if not exists public.veto_chart_paper_agents (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid references auth.users(id) on delete cascade,
 public_observer boolean not null default false,
 symbol text not null check (symbol in ('BTC','ETH','SOL')),
 strategy text not null check(strategy in ('MOMENTUM','MEAN_REVERSION','BREAKOUT')),
 risk_mode text not null check(risk_mode in ('conservative','balanced','aggressive')),
 status text not null default 'RUNNING' check(status in ('RUNNING','PAUSED','RISK_HALTED')),
 initial_usd numeric(24,6) not null check(initial_usd >= 1 and initial_usd <= 1000000000000),
 cash_usd numeric(27,6) not null check(cash_usd >= 0),
 qty numeric(30,14) not null default 0 check(qty >= 0),
 basis_usd numeric(24,10) not null default 0 check(basis_usd >= 0),
 realized_usd numeric(27,6) not null default 0,
 fees_usd numeric(27,6) not null default 0 check(fees_usd >= 0),
 high_water_usd numeric(27,6) not null check(high_water_usd > 0),
 last_slot timestamptz,
 last_price numeric(24,10),
 last_observed_at timestamptz,
 last_fill_at timestamptz,
 tick_count integer not null default 0,
 last_decision text not null default 'WAIT',
 last_reason text not null default 'Awaiting first server market observation',
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 constraint veto_paper_owner_or_observer check (
   (public_observer=true and owner_user_id is null) or
   (public_observer=false and owner_user_id is not null)
 )
);
create index if not exists veto_chart_paper_active on public.veto_chart_paper_agents (status,symbol)
 where status='RUNNING';
create index if not exists veto_chart_paper_user on public.veto_chart_paper_agents (owner_user_id,created_at desc);

create table if not exists public.veto_chart_paper_ticks (
 run_id uuid not null references public.veto_chart_paper_agents(id) on delete cascade,
 slot timestamptz not null,
 observed_at timestamptz not null,
 market_price numeric(24,10) not null check (market_price>0),
 decision text not null check(decision in ('BUY','CLOSE','WAIT','HALT')),
 reason text not null,
 equity_usd numeric(27,6) not null check(equity_usd >= 0),
 source text not null default 'HYPERLIQUID_PUBLIC_MID',
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(run_id,slot)
);
create table if not exists public.veto_chart_paper_fills (
 id uuid primary key default gen_random_uuid(),
 run_id uuid not null references public.veto_chart_paper_agents(id) on delete cascade,
 slot timestamptz not null,
 action text not null check(action in ('BUY','CLOSE')),
 symbol text not null,
 strategy text not null,
 market_price numeric(24,10) not null check(market_price>0),
 modeled_price numeric(24,10) not null check(modeled_price>0),
 qty numeric(30,14) not null check(qty>0),
 notional_usd numeric(27,6) not null check(notional_usd>0),
 fee_usd numeric(27,6) not null check(fee_usd>=0),
 pnl_usd numeric(27,6) not null default 0,
 balance_after_usd numeric(27,6) not null,
 reason text not null,
 observed_at timestamptz not null,
 recorded_at timestamptz not null default clock_timestamp(),
 source text not null default 'PAPER_MODELLED_FILL',
 unique(run_id,slot)
);
create index if not exists veto_chart_paper_fills_recent
 on public.veto_chart_paper_fills(run_id,recorded_at desc);
alter table public.veto_chart_paper_agents enable row level security;
alter table public.veto_chart_paper_ticks enable row level security;
alter table public.veto_chart_paper_fills enable row level security;
revoke all on public.veto_chart_paper_agents,public.veto_chart_paper_ticks,
 public.veto_chart_paper_fills from public,anon,authenticated;

create or replace function public.veto_chart_paper_control(
 p_action text, p_run_id uuid default null,
 p_symbol text default 'BTC', p_strategy text default 'MOMENTUM',
 p_risk text default 'balanced', p_initial_usd numeric default 1000
) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid := (select auth.uid());
 a text:=upper(trim(p_action));
 s text:=upper(trim(p_symbol));
 st text:=upper(trim(p_strategy));
 risk text:=lower(trim(p_risk));
 r public.veto_chart_paper_agents%rowtype;
 n integer;
begin
 if u is null then raise exception 'SIGN_IN_REQUIRED'; end if;
 if a not in ('START','PAUSE','RESUME') then raise exception 'INVALID_ACTION'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(u::text));
 if a='START' then
  if s not in ('BTC','ETH','SOL') or st not in ('MOMENTUM','MEAN_REVERSION','BREAKOUT')
    or risk not in ('conservative','balanced','aggressive')
    then raise exception 'INVALID_CONFIGURATION'; end if;
  if p_initial_usd is null or p_initial_usd<1 or p_initial_usd>1000000000000
    then raise exception 'INVALID_VIRTUAL_CAPITAL'; end if;
  select count(*) into n from public.veto_chart_paper_agents
   where owner_user_id=u and status='RUNNING';
  if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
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
  if r.status='RISK_HALTED' then raise exception 'RISK_HALT_REQUIRES_REVIEW'; end if;
  if a='RESUME' and r.status<>'RUNNING' then
    select count(*) into n from public.veto_chart_paper_agents
     where owner_user_id=u and status='RUNNING';
    if n>=3 then raise exception 'MAX_THREE_ACTIVE_AGENTS'; end if;
  end if;
  update public.veto_chart_paper_agents set
   status=case when a='PAUSE' then 'PAUSED' else 'RUNNING' end,
   updated_at=clock_timestamp()
   where id=r.id returning * into r;
 end if;
 return jsonb_build_object('id',r.id,'status',r.status,'symbol',r.symbol,
  'strategy',r.strategy,'risk_mode',r.risk_mode,'mode','FORWARD_PAPER');
end $$;
revoke all on function public.veto_chart_paper_control(text,uuid,text,text,text,numeric) from public,anon,authenticated;
grant execute on function public.veto_chart_paper_control(text,uuid,text,text,text,numeric) to authenticated;

create or replace function public.veto_chart_paper_view_run(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select pg_catalog.jsonb_build_object(
 'id',r.id,'public_observer',r.public_observer,'symbol',r.symbol,'strategy',r.strategy,
 'risk_mode',r.risk_mode,'status',r.status,'initial',r.initial_usd,'cash',r.cash_usd,
 'qty',r.qty,'basis',r.basis_usd,'realized',r.realized_usd,
 'fees',r.fees_usd,'high_water',r.high_water_usd,'last_price',r.last_price,
 'last_observed_at',r.last_observed_at,'last_decision',r.last_decision,
 'last_reason',r.last_reason,'last_fill_at',r.last_fill_at,'tick_count',r.tick_count,
 'created_at',r.created_at,'updated_at',r.updated_at,
 'equity',case when r.last_price is not null then r.cash_usd+r.qty*r.last_price
 else r.cash_usd end,
 'ticks',coalesce((
   select pg_catalog.jsonb_agg(to_jsonb(t) order by t.observed_at desc)
   from (select slot,observed_at,market_price,decision,reason,equity_usd,source,recorded_at
    from public.veto_chart_paper_ticks where run_id=r.id order by slot desc limit 80) t
 ),'[]'::jsonb),
 'fills',coalesce((
   select pg_catalog.jsonb_agg(to_jsonb(f) order by f.observed_at desc)
   from (select id,slot,action,symbol,strategy,market_price,modeled_price,
    qty,notional_usd,fee_usd,pnl_usd,balance_after_usd,reason,observed_at,recorded_at,source
    from public.veto_chart_paper_fills where run_id=r.id order by recorded_at desc limit 60) f
 ),'[]'::jsonb)
 )
 from public.veto_chart_paper_agents r
 where r.id=p_id and
  (r.public_observer or
   (r.owner_user_id is not null and r.owner_user_id=(select auth.uid())))
$$;
revoke all on function public.veto_chart_paper_view_run(uuid) from public,anon,authenticated;
grant execute on function public.veto_chart_paper_view_run(uuid) to anon,authenticated;

create or replace function public.veto_chart_paper_dashboard()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid := (select auth.uid());
begin
 if u is null then raise exception 'SIGN_IN_REQUIRED'; end if;
 return pg_catalog.jsonb_build_object('mode','FORWARD_PAPER',
  'runs',coalesce((
   select pg_catalog.jsonb_agg(public.veto_chart_paper_view_run(r.id)
     order by r.created_at desc)
   from (select id,created_at from public.veto_chart_paper_agents
    where owner_user_id=u order by created_at desc limit 30) r
  ),'[]'::jsonb));
end $$;
revoke all on function public.veto_chart_paper_dashboard() from public,anon,authenticated;
grant execute on function public.veto_chart_paper_dashboard() to authenticated;

create or replace function public.veto_chart_paper_observer()
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(
  (select public.veto_chart_paper_view_run(id)
   from public.veto_chart_paper_agents
   where public_observer order by created_at limit 1),
  pg_catalog.jsonb_build_object('status','UNAVAILABLE','mode','FORWARD_PAPER'))
$$;
revoke all on function public.veto_chart_paper_observer() from public,anon,authenticated;
grant execute on function public.veto_chart_paper_observer() to anon,authenticated;

create or replace function public.veto_chart_paper_worker_list()
returns jsonb language sql security definer set search_path='' as $$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'id',id,'symbol',symbol,'strategy',strategy)), '[]'::jsonb)
 from (select id,symbol,strategy from public.veto_chart_paper_agents
  where status='RUNNING' order by updated_at limit 30) r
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
 if not found or r.status<>'RUNNING' then return pg_catalog.jsonb_build_object('state','INACTIVE'); end if;
 if r.last_slot is not null and slot<=r.last_slot
  then return pg_catalog.jsonb_build_object('state','DUPLICATE'); end if;
 -- Only prices received after START can create fills; no backdated execution.
 if p_at<r.created_at then return pg_catalog.jsonb_build_object('state','BEFORE_START'); end if;
 v_cash:=r.cash_usd;v_qty:=r.qty;v_basis:=r.basis_usd;v_realized:=r.realized_usd;
 v_fees:=r.fees_usd;v_status:=r.status;
 v_reason:=left(trim(p_reason),300);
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

-- A single observation-only VETO bot is visible without requiring visitors to sign in.
-- It has the same prospective execution guards as each owner paper account.
insert into public.veto_chart_paper_agents(public_observer,symbol,strategy,risk_mode,status,
 initial_usd,cash_usd,high_water_usd)
select true,'BTC','MOMENTUM','balanced','RUNNING',1000,1000,1000
where not exists (select 1 from public.veto_chart_paper_agents where public_observer=true);
