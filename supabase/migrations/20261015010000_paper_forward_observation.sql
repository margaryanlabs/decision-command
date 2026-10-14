-- VETO Paper Forward Observation Lock / private server-owned charter.
-- No exchange authority. No synthetic trades. Existing agents are unchanged.
create table if not exists veto.paper_forward_studies (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null unique references veto.paper_lab_runs(id) on delete restrict,
  owner_user_id uuid not null,
  symbol text not null,
  strategy text not null,
  initial_usd numeric(20,8) not null check (initial_usd>0),
  stop_trigger_at_lock numeric,
  target_trigger_at_lock numeric,
  locked_at timestamptz not null,
  begins_at timestamptz not null,
  expires_at timestamptz not null,
  min_valid_closes integer not null default 30 check (min_valid_closes=30),
  protocol text not null default 'OBSERVATION_ONLY_V1',
  constraint study_valid_times check (locked_at < begins_at and begins_at < expires_at)
);
alter table veto.paper_forward_studies enable row level security;
revoke all on veto.paper_forward_studies from public,anon,authenticated;
drop policy if exists paper_forward_owner_read on veto.paper_forward_studies;
create policy paper_forward_owner_read on veto.paper_forward_studies
 for select to authenticated using(owner_user_id=(select auth.uid()));

create or replace function public.veto_paper_forward_lock(p_run_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
 v_owner uuid:=auth.uid();
 v_run veto.paper_lab_runs%rowtype;
 v_lock veto.paper_forward_studies%rowtype;
 v_now timestamptz:=clock_timestamp();
 v_created integer:=0;
begin
 if v_owner is null or p_run_id is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_run from veto.paper_lab_runs r
  where r.id=p_run_id and r.owner_user_id=v_owner;
 if not found then raise exception 'RUN_NOT_OWNED'; end if;
 select * into v_lock from veto.paper_forward_studies s where s.run_id=p_run_id;
 if not found then
  if v_run.status<>'RUNNING' or v_run.last_tick_at is null or
   v_run.last_tick_at>v_now+interval '5 seconds' or
   v_run.last_tick_at<v_now-interval '3 minutes' then
    raise exception 'RUN_NOT_FRESH';
  end if;
  insert into veto.paper_forward_studies
   (run_id,owner_user_id,symbol,strategy,initial_usd,stop_trigger_at_lock,
    target_trigger_at_lock,locked_at,begins_at,expires_at)
  values
   (v_run.id,v_owner,v_run.symbol,v_run.strategy,v_run.initial_usd,
    v_run.stop_trigger_usd,v_run.target_trigger_usd,v_now,
    date_trunc('minute',v_now)+interval '1 minute',
    date_trunc('minute',v_now)+interval '14 days 1 minute')
  on conflict (run_id) do nothing;
  get diagnostics v_created=row_count;
  select * into v_lock from veto.paper_forward_studies where run_id=p_run_id;
 end if;
 return jsonb_build_object(
  'status',case when v_created=1 then 'LOCKED' else 'EXISTING' end,
  'study_id',v_lock.id,
  'run_id',v_lock.run_id,
  'symbol',v_lock.symbol,
  'strategy',v_lock.strategy,
  'initial_usd',v_lock.initial_usd,
  'locked_at',v_lock.locked_at,
  'begins_at',v_lock.begins_at,
  'expires_at',v_lock.expires_at,
  'protocol',v_lock.protocol,
  'independently_validated',false,
  'real_trading_authority',false
 );
end;
$fn$;

create or replace function public.veto_paper_forward_status(p_run_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $fn$
declare
 v_owner uuid:=auth.uid();
 v_run veto.paper_lab_runs%rowtype;
 v_lock veto.paper_forward_studies%rowtype;
 v_now timestamptz:=clock_timestamp();
 v_marks bigint:=0;
 v_first timestamptz;
 v_last timestamptz;
 v_closes bigint:=0;
 v_orphan bigint:=0;
 v_days bigint:=0;
 v_net numeric:=0;
 v_expected bigint:=0;
 v_drift boolean:=false;
begin
 if v_owner is null or p_run_id is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_run from veto.paper_lab_runs r
  where r.id=p_run_id and r.owner_user_id=v_owner;
 if not found then raise exception 'RUN_NOT_OWNED'; end if;
 select * into v_lock from veto.paper_forward_studies s
  where s.run_id=p_run_id and s.owner_user_id=v_owner;
 if not found then return jsonb_build_object('status','NOT_REGISTERED','run_id',p_run_id); end if;

 select count(*),min(m.slot),max(m.slot) into v_marks,v_first,v_last
  from veto.paper_lab_marks m
  where m.run_id=p_run_id and m.slot>=v_lock.begins_at
   and m.slot<v_lock.expires_at;
 with ordered as (
  select f.side,f.realized_pnl_delta,f.slot,
   lag(f.side) over (order by f.slot,f.created_at,f.id) as previous_side
  from veto.paper_lab_fills f
  where f.run_id=p_run_id and f.slot>=v_lock.begins_at
   and f.slot<v_lock.expires_at
 )
 select
  count(*) filter(where side='CLOSE' and previous_side='BUY'),
  count(*) filter(where side='CLOSE' and previous_side is distinct from 'BUY'),
  count(distinct (slot at time zone 'UTC')::date)
   filter(where side='CLOSE' and previous_side='BUY'),
  coalesce(sum(realized_pnl_delta)
   filter(where side='CLOSE' and previous_side='BUY'),0)
 into v_closes,v_orphan,v_days,v_net from ordered;

 v_expected:=greatest(0,floor(extract(epoch from
   least(v_now,v_lock.expires_at)-v_lock.begins_at)/60))::bigint;
 v_drift:=v_run.symbol<>v_lock.symbol or v_run.strategy<>v_lock.strategy
   or v_run.initial_usd<>v_lock.initial_usd
   or v_run.stop_trigger_usd is distinct from v_lock.stop_trigger_at_lock
   or v_run.target_trigger_usd is distinct from v_lock.target_trigger_at_lock;
 return jsonb_build_object(
  'status',case when v_drift then 'PARAMETER_DRIFT'
    when v_now>=v_lock.expires_at then 'WINDOW_FINISHED'
    when v_run.status<>'RUNNING' then 'RUN_NOT_ACTIVE'
    else 'OBSERVING' end,
  'study_id',v_lock.id,'run_id',v_lock.run_id,
  'symbol',v_lock.symbol,'strategy',v_lock.strategy,'protocol',v_lock.protocol,
  'locked_at',v_lock.locked_at,'begins_at',v_lock.begins_at,
  'expires_at',v_lock.expires_at,
  'observed_marks',v_marks,'expected_minutes',v_expected,
  'first_mark_at',v_first,'last_mark_at',v_last,
  'post_lock_paired_closes',v_closes,'post_lock_orphan_closes',v_orphan,
  'unique_close_days',v_days,'paired_net_pnl_usd',v_net,
  'required_closes',v_lock.min_valid_closes,
  'parameter_drift_now',v_drift,
  'independently_validated',false,'real_trading_authority',false,
  'scope','FORWARD_WINDOW_PAPER_ONLY'
 );
end;
$fn$;

revoke all on function public.veto_paper_forward_lock(uuid) from public,anon;
revoke all on function public.veto_paper_forward_status(uuid) from public,anon;
grant execute on function public.veto_paper_forward_lock(uuid) to authenticated;
grant execute on function public.veto_paper_forward_status(uuid) to authenticated;
