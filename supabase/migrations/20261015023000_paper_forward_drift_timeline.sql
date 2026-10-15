-- VETO Paper Forward Study: irreversible parameter-drift latch and
-- 14 * 24h server-side source observation buckets.
-- Read-only to users, no modification to existing paper strategy logic.

alter table veto.paper_forward_studies
 add column if not exists first_param_drift_at timestamptz,
 add column if not exists first_param_drift_reason text;

create or replace function veto.paper_forward_audit_run_change()
returns trigger language plpgsql security definer set search_path=''
as $fn$
begin
 -- This AFTER trigger never mutates the paper run or its trading decisions.
 -- Record only the FIRST observed post-lock change, even if later reverted.
 update veto.paper_forward_studies s
 set first_param_drift_at=clock_timestamp(),
     first_param_drift_reason=case
       when new.symbol is distinct from old.symbol then 'SYMBOL_CHANGED'
       when new.strategy is distinct from old.strategy then 'STRATEGY_CHANGED'
       when new.initial_usd is distinct from old.initial_usd then 'STARTING_CASH_CHANGED'
       when new.stop_trigger_usd is distinct from old.stop_trigger_usd then 'STOP_CHANGED'
       when new.target_trigger_usd is distinct from old.target_trigger_usd then 'TARGET_CHANGED'
       when new.status is distinct from old.status then 'STATUS_CHANGED'
       else 'UNKNOWN'
     end
 where s.run_id=new.id and s.first_param_drift_at is null
   and s.locked_at<=clock_timestamp()
   and s.expires_at>clock_timestamp();
 return null;
end;
$fn$;

revoke all on function veto.paper_forward_audit_run_change() from public,anon,authenticated;
drop trigger if exists paper_forward_run_change_latch on veto.paper_lab_runs;
create trigger paper_forward_run_change_latch
 after update of symbol,strategy,initial_usd,stop_trigger_usd,target_trigger_usd,status
 on veto.paper_lab_runs for each row
 when (old.symbol is distinct from new.symbol or
       old.strategy is distinct from new.strategy or
       old.initial_usd is distinct from new.initial_usd or
       old.stop_trigger_usd is distinct from new.stop_trigger_usd or
       old.target_trigger_usd is distinct from new.target_trigger_usd or
       old.status is distinct from new.status)
 execute function veto.paper_forward_audit_run_change();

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
 v_live_drift boolean:=false;
 v_daily jsonb:='[]'::jsonb;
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

 -- Fourteen locked 24-hour buckets, never fabricated backfill.
 -- Buckets remain visible even while they are in the future.
 with time_buckets as (
  select x.i as idx, v_lock.begins_at + x.i * interval '1 day' as start_at
  from generate_series(0,13) as x(i)
 ), marks_per_day as (
  select floor(extract(epoch from (m.slot-v_lock.begins_at))/86400)::integer as idx,
   count(*) as marks
  from veto.paper_lab_marks m
  where m.run_id=p_run_id and m.slot>=v_lock.begins_at and m.slot<v_lock.expires_at
  group by 1
 ), fills_per_day as (
  select floor(extract(epoch from (f.slot-v_lock.begins_at))/86400)::integer as idx,
   count(*) filter(where f.side='BUY') as buys,
   count(*) filter(where f.side='CLOSE') as closes
  from veto.paper_lab_fills f
  where f.run_id=p_run_id and f.slot>=v_lock.begins_at and f.slot<v_lock.expires_at
  group by 1
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'day_index',b.idx,'start_at',b.start_at,
  'expected_minutes',greatest(0,least(1440,floor(extract(epoch from
      (least(v_now,b.start_at+interval '1 day')-b.start_at))/60)))::integer,
  'marks',coalesce(m.marks,0),
  'buys',coalesce(f.buys,0),'closes',coalesce(f.closes,0)
 ) order by b.idx),'[]'::jsonb) into v_daily
 from time_buckets b
 left join marks_per_day m on m.idx=b.idx
 left join fills_per_day f on f.idx=b.idx;

 v_expected:=greatest(0,floor(extract(epoch from
   least(v_now,v_lock.expires_at)-v_lock.begins_at)/60))::bigint;
 v_live_drift:=v_run.symbol<>v_lock.symbol or v_run.strategy<>v_lock.strategy
   or v_run.initial_usd<>v_lock.initial_usd
   or v_run.stop_trigger_usd is distinct from v_lock.stop_trigger_at_lock
   or v_run.target_trigger_usd is distinct from v_lock.target_trigger_at_lock;
 v_drift:=v_live_drift or v_lock.first_param_drift_at is not null;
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
  'parameter_drift_now',v_live_drift,
  'ever_parameter_drift',v_drift,
  'first_parameter_drift_at',v_lock.first_param_drift_at,
  'first_parameter_drift_reason',v_lock.first_param_drift_reason,
  'days',v_daily,
  'independently_validated',false,'real_trading_authority',false,
  'scope','FORWARD_WINDOW_PAPER_ONLY'
 );
end;
$fn$;

revoke all on function public.veto_paper_forward_status(uuid) from public,anon;
grant execute on function public.veto_paper_forward_status(uuid) to authenticated;
