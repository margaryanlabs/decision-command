-- VETO Private Hindsight Lab. Isolated illustrative replay; never forward-paper proof.
-- Historical bar timestamps are not execution timestamps. generated_at is immutable.
create schema if not exists veto;

create table if not exists veto.private_hindsight_runs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol in ('BTC','ETH','SOL')),
  status text not null check (status in ('RUNNING','PAUSED')),
  initial_usd numeric(24,6) not null check (initial_usd >= 1 and initial_usd <= 1000000000000),
  balance_usd numeric(30,6) not null check (balance_usd > 0),
  since_at timestamptz not null default clock_timestamp(),
  last_bar_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  constraint private_hindsight_last_bar_after_created check (last_bar_at is null or last_bar_at <= updated_at)
);
create index if not exists private_hindsight_runs_active
  on veto.private_hindsight_runs(status,symbol,created_at) where status = 'RUNNING';
create index if not exists private_hindsight_runs_owner
  on veto.private_hindsight_runs(owner_user_id,created_at desc);

create table if not exists veto.private_hindsight_trades (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references veto.private_hindsight_runs(id) on delete cascade,
  bar_at timestamptz not null,
  entered_at timestamptz not null,
  exited_at timestamptz not null,
  generated_at timestamptz not null default clock_timestamp(),
  symbol text not null,
  direction text not null check (direction in ('LONG','SHORT')),
  entry_price numeric(24,10) not null check (entry_price > 0),
  exit_price numeric(24,10) not null check (exit_price > 0),
  quantity numeric(30,14) not null check (quantity > 0),
  fees_usd numeric(24,10) not null check (fees_usd >= 0),
  pnl_usd numeric(24,10) not null,
  balance_after_usd numeric(30,6) not null,
  source text not null default 'HYPERLIQUID_CLOSED_CANDLE_1M',
  methodology text not null default 'EX_POST_OPTIMAL_DIRECTION',
  unique(run_id,bar_at),
  constraint private_hindsight_timestamp_integrity check
    (entered_at = bar_at and exited_at = bar_at + interval '1 minute'
      and generated_at > exited_at)
);
create index if not exists private_hindsight_trades_recent
  on veto.private_hindsight_trades(run_id,bar_at desc);

alter table veto.private_hindsight_runs enable row level security;
alter table veto.private_hindsight_trades enable row level security;
revoke all on veto.private_hindsight_runs,veto.private_hindsight_trades from public,anon,authenticated;
-- No client table writes. All mutations are owner-authenticated RPC or service_role only.

-- Feature is OFF for all accounts until an administrator grants server-managed
-- app_metadata.veto_private_hindsight_access=true to the private owner's user.
-- User-editable metadata is never trusted for authorization.
create or replace function public.veto_private_hindsight_allowed()
returns boolean language sql security definer set search_path = ''
as $
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.raw_app_meta_data ->> 'veto_private_hindsight_access' = 'true'
  )
$;
revoke all on function public.veto_private_hindsight_allowed() from public,anon,authenticated;
grant execute on function public.veto_private_hindsight_allowed() to authenticated;

create or replace function public.veto_private_hindsight_control(
  p_action text, p_symbol text default 'BTC',
  p_initial_usd numeric default 1000, p_run_id uuid default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_run veto.private_hindsight_runs%rowtype;
  v_count integer;
  v_action text := upper(trim(p_action));
  v_symbol text := upper(trim(p_symbol));
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.veto_private_hindsight_allowed() then raise exception 'PRIVATE_ACCESS_REQUIRED'; end if;
  if v_action not in ('START','PAUSE','RESUME') then raise exception 'INVALID_ACTION'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_uid::text));
  if v_action='START' then
    if v_symbol not in ('BTC','ETH','SOL') then raise exception 'INVALID_SYMBOL'; end if;
    if p_initial_usd is null or p_initial_usd < 1 or p_initial_usd > 1000000000000
       then raise exception 'INVALID_VIRTUAL_BALANCE'; end if;
    select count(*) into v_count from veto.private_hindsight_runs
      where owner_user_id=v_uid and status='RUNNING';
    if v_count>=3 then raise exception 'MAX_THREE_SIMULATIONS'; end if;
    select count(*) into v_count from veto.private_hindsight_runs where owner_user_id=v_uid;
    if v_count>=30 then raise exception 'ARCHIVE_REQUIRED_MAX_THIRTY'; end if;
    insert into veto.private_hindsight_runs(owner_user_id,symbol,status,initial_usd,balance_usd)
      values(v_uid,v_symbol,'RUNNING',p_initial_usd,p_initial_usd) returning * into v_run;
  else
    if p_run_id is null then raise exception 'RUN_ID_REQUIRED'; end if;
    select * into v_run from veto.private_hindsight_runs
      where id=p_run_id and owner_user_id=v_uid for update;
    if not found then raise exception 'RUN_NOT_FOUND'; end if;
    if v_action='PAUSE' then
      update veto.private_hindsight_runs
        set status='PAUSED',updated_at=clock_timestamp()
        where id=v_run.id returning * into v_run;
    else
      if v_run.status='PAUSED' then
        select count(*) into v_count from veto.private_hindsight_runs
          where owner_user_id=v_uid and status='RUNNING';
        if v_count>=3 then raise exception 'MAX_THREE_SIMULATIONS'; end if;
        update veto.private_hindsight_runs
          set status='RUNNING',since_at=clock_timestamp(),updated_at=clock_timestamp()
          where id=v_run.id returning * into v_run;
      end if;
    end if;
  end if;
  return pg_catalog.jsonb_build_object('id',v_run.id,'status',v_run.status,
    'mode','PRIVATE_HINDSIGHT_EX_POST','balance_usd',v_run.balance_usd);
end $$;
revoke all on function public.veto_private_hindsight_control(text,text,numeric,uuid)
  from public,anon,authenticated;
grant execute on function public.veto_private_hindsight_control(text,text,numeric,uuid)
  to authenticated;

create or replace function public.veto_private_hindsight_dashboard()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.veto_private_hindsight_allowed() then raise exception 'PRIVATE_ACCESS_REQUIRED'; end if;
  return pg_catalog.jsonb_build_object(
    'mode','PRIVATE_HINDSIGHT_EX_POST',
    'runs',coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
       'id',r.id,'symbol',r.symbol,'status',r.status,
       'initial',r.initial_usd,'balance',r.balance_usd,
       'created_at',r.created_at,'updated_at',r.updated_at,'last_bar_at',r.last_bar_at,
       'trades',coalesce((select pg_catalog.jsonb_agg(to_jsonb(t) order by t.bar_at desc)
         from (select x.bar_at,x.entered_at,x.exited_at,x.generated_at,x.direction,
           x.entry_price,x.exit_price,x.quantity,x.fees_usd,x.pnl_usd,
           x.balance_after_usd,x.source,x.methodology
         from veto.private_hindsight_trades x
         where x.run_id=r.id order by x.bar_at desc limit 60) t),'[]'::jsonb)
       ) order by r.created_at desc)
       from (select * from veto.private_hindsight_runs
         where owner_user_id=v_uid order by created_at desc limit 30) r),'[]'::jsonb));
end $$;
revoke all on function public.veto_private_hindsight_dashboard() from public,anon,authenticated;
grant execute on function public.veto_private_hindsight_dashboard() to authenticated;

create or replace function public.veto_private_hindsight_worker_list()
returns jsonb language sql security definer set search_path = ''
as $$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
 'id',id,'symbol',symbol)),'[]'::jsonb)
 from (select id,symbol from veto.private_hindsight_runs
 where status='RUNNING' order by updated_at asc limit 30) r
$$;
revoke all on function public.veto_private_hindsight_worker_list() from public,anon,authenticated;
grant execute on function public.veto_private_hindsight_worker_list() to service_role;

create or replace function public.veto_private_hindsight_worker_record(
  p_run_id uuid,p_bar_start timestamptz,p_open numeric,p_close numeric
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
 r veto.private_hindsight_runs%rowtype;
 v_now timestamptz := clock_timestamp();
 v_side text;
 v_entry numeric; v_exit numeric; v_qty numeric; v_fee numeric; v_pnl numeric;
 v_slippage numeric := 0.0001; -- 1bp per side, illustrative
 v_fee_fraction numeric := 0.0001; -- 1bp per side, illustrative
begin
  if p_run_id is null or p_bar_start is null or p_open is null or p_close is null
    or p_open<=0 or p_close<=0 or p_open>10000000000 or p_close>10000000000
    or p_bar_start > v_now - interval '3 seconds'
    or p_bar_start < v_now - interval '65 minutes'
    or date_trunc('minute',p_bar_start)<>p_bar_start
    or p_bar_start + interval '1 minute' > v_now - interval '3 seconds'
    then raise exception 'INVALID_COMPLETED_CANDLE'; end if;
  select * into r from veto.private_hindsight_runs
    where id=p_run_id for update;
  if not found or r.status <> 'RUNNING' then
    return pg_catalog.jsonb_build_object('status','INACTIVE'); end if;
  if (r.last_bar_at is not null and p_bar_start<=r.last_bar_at)
    or p_bar_start < date_trunc('minute',r.since_at) + interval '1 minute' then
    return pg_catalog.jsonb_build_object('status','OUT_OF_WINDOW'); end if;
  v_side:=case when p_close>=p_open then 'LONG' else 'SHORT' end;
  v_entry:=case when v_side='LONG'
    then p_open*(1+v_slippage) else p_open*(1-v_slippage) end;
  v_exit:=case when v_side='LONG'
    then p_close*(1-v_slippage) else p_close*(1+v_slippage) end;
  v_qty:=r.balance_usd*0.25/p_open; -- 25% paper notional per closed bar
  v_fee:=(v_entry+v_exit)*v_qty*v_fee_fraction;
  v_pnl:=case when v_side='LONG' then
    (v_exit-v_entry)*v_qty-v_fee else (v_entry-v_exit)*v_qty-v_fee end;
  update veto.private_hindsight_runs
     set last_bar_at=p_bar_start,updated_at=v_now where id=r.id;
  -- Only retrospectively profitable moves are selected. That is intentional
  -- selection bias, NOT evidence of predictive or executable trading.
  if v_pnl <= 0 then
    return pg_catalog.jsonb_build_object('status','SKIP','reason','NO_POSITIVE_EX_POST_NET');
  end if;
  insert into veto.private_hindsight_trades
    (run_id,bar_at,entered_at,exited_at,generated_at,symbol,direction,
     entry_price,exit_price,quantity,fees_usd,pnl_usd,balance_after_usd)
    values (r.id,p_bar_start,p_bar_start,p_bar_start+interval '1 minute',v_now,
       r.symbol,v_side,v_entry,v_exit,v_qty,v_fee,v_pnl,r.balance_usd+v_pnl);
  update veto.private_hindsight_runs
    set balance_usd=balance_usd+v_pnl,updated_at=v_now where id=r.id;
  return pg_catalog.jsonb_build_object('status','ILLUSTRATIVE_TRADE','pnl_usd',v_pnl,
    'generated_at',v_now,'bar_at',p_bar_start,'mode','PRIVATE_HINDSIGHT_EX_POST');
end $$;
revoke all on function public.veto_private_hindsight_worker_record(uuid,timestamptz,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.veto_private_hindsight_worker_record(uuid,timestamptz,numeric,numeric)
 to service_role;
