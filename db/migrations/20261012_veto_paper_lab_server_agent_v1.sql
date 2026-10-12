-- VETO Paper Agent research sandbox v1.
-- Independent prospective *experiment* ledger, not the existing governed paper
-- execution authority. No real exchange credentials, transport or order grants.
create table if not exists veto.paper_lab_runs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol in ('BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','SUI','AAVE')),
  strategy text not null check (strategy in ('MOMENTUM','MEAN_REVERSION','BREAKOUT')),
  status text not null default 'PAUSED' check (status in ('RUNNING','PAUSED','HALTED')),
  initial_usd numeric(20,6) not null check (initial_usd in (100,1000,10000,100000,1000000)),
  cash_usd numeric(20,6) not null check (cash_usd>=0),
  qty numeric(30,14) not null default 0 check (qty>=0),
  basis_usd numeric(20,6) not null default 0 check (basis_usd>=0),
  realized_pnl_usd numeric(20,6) not null default 0,
  fees_usd numeric(20,6) not null default 0 check (fees_usd>=0),
  last_fill_at timestamptz,
  last_tick_at timestamptz,
  last_price numeric(24,10),
  high_water_usd numeric(20,6) not null check(high_water_usd>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_user_id,symbol,strategy)
);
create table if not exists veto.paper_lab_marks (
  run_id uuid not null references veto.paper_lab_runs(id) on delete cascade,
  slot timestamptz not null,
  price numeric(24,10) not null check(price>0),
  volume_24h numeric(24,4) not null check(volume_24h>=0),
  funding numeric(18,10) not null,
  decision text not null check (decision in ('BUY','CLOSE','WAIT','BLOCKED')),
  reason text not null,
  equity_usd numeric(20,6) not null check(equity_usd>=0),
  primary key(run_id,slot)
);
create index if not exists paper_lab_marks_recent on veto.paper_lab_marks(run_id,slot desc);
create table if not exists veto.paper_lab_fills (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references veto.paper_lab_runs(id) on delete cascade,
  slot timestamptz not null,
  side text not null check(side in ('BUY','CLOSE')),
  symbol text not null,
  strategy text not null,
  reason text not null,
  reference_price numeric(24,10) not null check(reference_price>0),
  modeled_price numeric(24,10) not null check(modeled_price>0),
  qty numeric(30,14) not null check(qty>0),
  notional_usd numeric(20,6) not null check(notional_usd>0),
  fee_usd numeric(20,6) not null check(fee_usd>=0),
  cash_after_usd numeric(20,6) not null,
  realized_pnl_delta numeric(20,6) not null default 0,
  created_at timestamptz not null default now(),
  unique(run_id,slot)
);
create index if not exists paper_lab_fills_recent on veto.paper_lab_fills(run_id,created_at desc);
alter table veto.paper_lab_runs enable row level security;
alter table veto.paper_lab_marks enable row level security;
alter table veto.paper_lab_fills enable row level security;
revoke all on veto.paper_lab_runs,veto.paper_lab_marks,veto.paper_lab_fills from public,anon,authenticated;
-- Authenticated clients use owner-verified RPC only. Worker runs with service_role.
create or replace function public.veto_paper_lab_control(
  p_symbol text,p_strategy text,p_action text,p_initial_usd numeric default 1000
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid := (select auth.uid()); v_symbol text:=upper(trim(p_symbol));
  v_strategy text:=upper(trim(p_strategy)); v_action text:=upper(trim(p_action));
  v_run veto.paper_lab_runs%rowtype; v_count integer;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 if v_symbol not in ('BTC','ETH','SOL','BNB','XRP','DOGE','AVAX','LINK','SUI','AAVE')
  or v_strategy not in ('MOMENTUM','MEAN_REVERSION','BREAKOUT')
  or v_action not in ('START','PAUSE') then raise exception 'INVALID_PAPER_LAB_CONTROL'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
 select * into v_run from veto.paper_lab_runs
  where owner_user_id=v_uid and symbol=v_symbol and strategy=v_strategy for update;
 if v_action='START' then
   if v_run.id is null then
     if p_initial_usd not in (100,1000,10000,100000,1000000) then raise exception 'INVALID_INITIAL_USD'; end if;
     select count(*) into v_count from veto.paper_lab_runs where owner_user_id=v_uid and status='RUNNING';
     if v_count >= 3 then raise exception 'MAX_THREE_CONCURRENT_PAPER_AGENTS'; end if;
     insert into veto.paper_lab_runs(owner_user_id,symbol,strategy,status,initial_usd,cash_usd,high_water_usd)
      values(v_uid,v_symbol,v_strategy,'RUNNING',p_initial_usd,p_initial_usd,p_initial_usd) returning * into v_run;
   else
     if v_run.status='HALTED' then raise exception 'RISK_HALT_REQUIRES_REVIEW'; end if;
     if v_run.status<>'RUNNING' then
       select count(*) into v_count from veto.paper_lab_runs where owner_user_id=v_uid and status='RUNNING';
       if v_count >= 3 then raise exception 'MAX_THREE_CONCURRENT_PAPER_AGENTS'; end if;
       update veto.paper_lab_runs set status='RUNNING',updated_at=now()
       where id=v_run.id returning * into v_run;
     end if;
   end if;
 else
   if v_run.id is null then raise exception 'PAPER_AGENT_NOT_FOUND'; end if;
   update veto.paper_lab_runs set status='PAUSED',updated_at=now()
    where id=v_run.id and status<>'HALTED' returning * into v_run;
 end if;
 return jsonb_build_object('id',v_run.id,'status',v_run.status,'symbol',v_run.symbol,'strategy',v_run.strategy);
end $$;
revoke all on function public.veto_paper_lab_control(text,text,text,numeric) from public,anon;
grant execute on function public.veto_paper_lab_control(text,text,text,numeric) to authenticated;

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

-- Cron token remains encrypted in vault; never exposed to clients or logging.
do $$ begin
 if not exists(select 1 from vault.secrets where name='veto_paper_lab_scheduler') then
   perform vault.create_secret(pg_catalog.encode(extensions.gen_random_bytes(32),'hex'),'veto_paper_lab_scheduler');
 end if;
end $$;
create or replace function public.veto_paper_lab_verify_scheduler(p_token text)
returns boolean language sql security definer set search_path=''
as $$ select coalesce(pg_catalog.length(p_token)>=40 and
  pg_catalog.encode(extensions.digest(p_token,'sha256'),'hex') =
  (select pg_catalog.encode(extensions.digest(decrypted_secret,'sha256'),'hex')
     from vault.decrypted_secrets where name='veto_paper_lab_scheduler' limit 1),false) $$;
revoke all on function public.veto_paper_lab_verify_scheduler(text) from public,anon,authenticated;
grant execute on function public.veto_paper_lab_verify_scheduler(text) to service_role;

create or replace function public.veto_paper_lab_worker_list()
returns jsonb language sql security definer set search_path=''
as $$ select coalesce(jsonb_agg(jsonb_build_object('id',id,'symbol',symbol)), '[]'::jsonb)
 from (select id,symbol from veto.paper_lab_runs where status='RUNNING'
 order by created_at asc limit 30) r $$;
revoke all on function public.veto_paper_lab_worker_list() from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_list() to service_role;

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
 if p_volume_24h < 5000000 or abs(p_funding)>0.003 then
   v_reason:='LIQUIDITY_OR_FUNDING_VETO';
 elsif r.high_water_usd>0 and v_equity<r.high_water_usd*0.95 then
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
 elsif v_n>=11 then
   if r.strategy='MOMENTUM' and v_fast>v_slow*1.00016 and p_price>v_prev then v_dec:='BUY';v_reason:='MOMENTUM_4_12';
   elsif r.strategy='MEAN_REVERSION' and p_price<v_slow*0.99915 and p_price>v_prev then v_dec:='BUY';v_reason:='MEAN_BOUNCE';
   elsif r.strategy='BREAKOUT' and p_price>v_hi*1.00014 then v_dec:='BUY';v_reason:='BREAKOUT_12';
   else v_reason:='NO_CONFIRMED_SIGNAL';end if;
 end if;
 if v_dec='BUY' then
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
revoke all on function public.veto_paper_lab_worker_tick(uuid,numeric,numeric,numeric) from public,anon,authenticated;
grant execute on function public.veto_paper_lab_worker_tick(uuid,numeric,numeric,numeric) to service_role;
