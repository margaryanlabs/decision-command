begin;

create table vc_live_internal.binance_futures_positions (
 entry_id uuid primary key references vc_live_internal.perpetual_jobs(id),
 account_id uuid not null references public.vc_live_exchange_accounts(id),
 take_bps integer not null check(take_bps between 10 and 10000),
 next_poll timestamptz not null default clock_timestamp(),
 lease uuid,
 lease_until timestamptz,
 completed_at timestamptz,
 reason text not null default 'PROTECTION_AWAITING_STOP'
);
create unique index vc_binance_one_managed_position on vc_live_internal.binance_futures_positions(account_id)
 where completed_at is null;
create index vc_binance_protection_poll on vc_live_internal.binance_futures_positions(next_poll,entry_id)
 where completed_at is null;

create table vc_live_internal.binance_futures_protection (
 id uuid primary key default gen_random_uuid(),
 entry_id uuid not null references vc_live_internal.binance_futures_positions(entry_id),
 kind text not null check(kind in ('STOP','TAKE')),
 generation integer not null check(generation between 1 and 20),
 quantity numeric(32,18) not null check(quantity>0 and quantity<'Infinity'::numeric),
 state text not null default 'PLANNED' check(state in ('PLANNED','SENDING','OPEN','CANCELLING','ENDED')),
 trigger numeric(32,18) check(trigger>0 and trigger<'Infinity'::numeric),
 venue_id text check(venue_id ~ '^[1-9][0-9]{0,23}$'),
 child_id text check(child_id ~ '^[1-9][0-9]{0,23}$'),
 child_filled numeric(32,18) check(child_filled>=0 and child_filled<'Infinity'::numeric),
 venue_status text,
 attempt_lease uuid,
 unique(entry_id,generation,kind),
 check(state='PLANNED' or trigger is not null),
 check(child_filled is null or (child_id is not null and child_filled<=quantity))
);
alter table vc_live_internal.binance_futures_positions enable row level security;
alter table vc_live_internal.binance_futures_protection enable row level security;
revoke all on vc_live_internal.binance_futures_positions,vc_live_internal.binance_futures_protection
 from public,anon,authenticated,service_role;

-- Preserve the consent terms that actually governed the entry.
alter table vc_live_internal.perpetual_jobs add column dispatched_take_bps integer
 check(dispatched_take_bps between 10 and 10000);

create function vc_live_internal.snapshot_futures_protection()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='DISPATCHING' and old.state<>'DISPATCHING' and new.venue='binance' then
  if exists(select 1 from vc_live_internal.binance_futures_positions p
      where p.account_id=new.account_id and p.completed_at is null) then
   raise exception 'FUTURES_POSITION_SETTLEMENT_REQUIRED' using errcode='23514';
  end if;
  if new.action='OPEN' then
   select b.take_profit_bps into new.dispatched_take_bps from vc_live_internal.live_bot_runs b
    where b.id=new.bot_run_id and b.owner_id=new.owner_id and b.account_id=new.account_id
      and b.revision=new.bot_revision and b.market='futures';
   if new.dispatched_take_bps is null then
    raise exception 'FUTURES_PROTECTION_TERMS_REQUIRED' using errcode='23514';
   end if;
  end if;
 end if;
 return new;
end;
$$;
create trigger vc_perp_snapshot_protection before update of state on vc_live_internal.perpetual_jobs
 for each row execute function vc_live_internal.snapshot_futures_protection();

create function vc_live_internal.start_futures_protection()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state in ('FILLED','PARTIAL_CANCELLED') and old.state not in ('FILLED','PARTIAL_CANCELLED')
    and new.filled>0 and new.dispatched_take_bps is not null and new.dispatch_lease_token is not null then
  insert into vc_live_internal.binance_futures_positions(entry_id,account_id,take_bps)
   values(new.id,new.account_id,new.dispatched_take_bps);
  insert into vc_live_internal.binance_futures_protection(entry_id,kind,generation,quantity)
   values(new.id,'STOP',1,new.filled),(new.id,'TAKE',1,new.filled);
 end if;
 return null;
end;
$$;
create trigger vc_start_futures_protection after update of state on vc_live_internal.perpetual_jobs
 for each row execute function vc_live_internal.start_futures_protection();

create function vc_live_internal.keep_protection_credentials()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.status='REVOKED' or (new.credential_fingerprint,new.encrypted_credentials,new.owner_id,new.mode,new.venue)
        is distinct from (old.credential_fingerprint,old.encrypted_credentials,old.owner_id,old.mode,old.venue))
    and exists(select 1 from vc_live_internal.binance_futures_positions p
       where p.account_id=old.id and p.completed_at is null) then
  raise exception 'FUTURES_POSITION_SETTLEMENT_REQUIRED' using errcode='23514';
 end if;
 return new;
end;
$$;
create trigger vc_keep_protection_credentials before update on public.vc_live_exchange_accounts
 for each row execute function vc_live_internal.keep_protection_credentials();

create function vc_live_internal.keep_protection_run()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.state='RUNNING' or new.state='DRAFT' or old.state='EMERGENCY' and new.state<>'EMERGENCY')
    and exists(select 1 from vc_live_internal.binance_futures_positions p
      where p.account_id=old.account_id and p.completed_at is null)
    and old.market='futures' then
  raise exception 'FUTURES_POSITION_SETTLEMENT_REQUIRED' using errcode='23514';
 end if;
 return new;
end;
$$;
create trigger vc_keep_protection_run before update on vc_live_internal.live_bot_runs
 for each row execute function vc_live_internal.keep_protection_run();

create function vc_live_internal.take_futures_protection()
returns jsonb language plpgsql security definer set search_path='' as $$
declare p vc_live_internal.binance_futures_positions%rowtype;
 j vc_live_internal.perpetual_jobs%rowtype;
 legs jsonb;
 closed numeric;
 price numeric;
 v_generation integer;
begin
 select * into p from vc_live_internal.binance_futures_positions
  where completed_at is null and next_poll<=clock_timestamp()
    and (lease_until is null or lease_until<=clock_timestamp())
  order by next_poll,entry_id for update skip locked limit 1;
 if not found then return null; end if;
 update vc_live_internal.binance_futures_positions set lease=gen_random_uuid(),
  lease_until=clock_timestamp()+interval '30 seconds' where entry_id=p.entry_id returning * into p;
 select * into strict j from vc_live_internal.perpetual_jobs where id=p.entry_id;
 select max(l.generation),coalesce(sum(l.child_filled),0) into v_generation,closed
  from vc_live_internal.binance_futures_protection l where l.entry_id=p.entry_id;
 select jsonb_agg(jsonb_build_object('id',l.id,'clientId',replace(l.id::text,'-',''),'kind',l.kind,
   'state',l.state,'trigger',trim_scale(l.trigger)::text,'venueId',l.venue_id,
   'childId',l.child_id,'settled',l.child_filled is not null,'quantity',trim_scale(l.quantity)::text) order by l.kind)
 into legs from vc_live_internal.binance_futures_protection l where l.entry_id=p.entry_id and l.generation=v_generation;
 if j.fill_verified_at is not null then
  select trunc(sum(f.price*f.quantity)/j.filled,18) into price
  from vc_live_internal.binance_futures_fills f where f.job_id=j.id;
 end if;
 return jsonb_build_object('id',j.id,'lease',p.lease,'ownerId',j.owner_id,'accountId',j.account_id,
  'fingerprint',j.credential_fingerprint,'base',j.base,'entrySide',j.side,'quantity',trim_scale(j.filled)::text,
  'stopPrice',trim_scale(j.stop_price)::text,'entryPrice',trim_scale(price)::text,'takeBps',p.take_bps,
  'closedQuantity',trim_scale(closed)::text,'generation',v_generation,'legs',legs);
end;
$$;

create function vc_live_internal.update_futures_protection(p_entry uuid,p_lease uuid,p_step text,p_data jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare p vc_live_internal.binance_futures_positions%rowtype;
 j vc_live_internal.perpetual_jobs%rowtype;
 l vc_live_internal.binance_futures_protection%rowtype;
 closed numeric;
 amount numeric;
 v_state text;
 v_id text;
 child text;
 observed timestamptz;
 now_at timestamptz;
 v_reason text;
 v_generation integer;
begin
 select * into p from vc_live_internal.binance_futures_positions
  where entry_id=p_entry and lease=p_lease and lease_until>clock_timestamp() and completed_at is null for update;
 if not found then return false; end if;
 select * into strict j from vc_live_internal.perpetual_jobs where id=p.entry_id;
 select max(x.generation),coalesce(sum(x.child_filled),0) into v_generation,closed
  from vc_live_internal.binance_futures_protection x
  where x.entry_id=p.entry_id;
 if p_data ? 'leg' then
  select * into l from vc_live_internal.binance_futures_protection where entry_id=p.entry_id and generation=v_generation and id=(p_data->>'leg')::uuid;
  if not found then return false; end if;
 end if;

 if p_step in ('send','cancel','complete','rearm') then
  now_at:=clock_timestamp();
  if p_step in ('complete','rearm') then
   observed:=to_timestamp((p_data->>'observedAt')::numeric/1000);
   if observed is null or observed not between now_at-interval '5 seconds' and now_at
      or j.fill_verified_at is null
      or exists(select 1 from vc_live_internal.binance_futures_protection x
         left join vc_live_internal.perpetual_jobs child_job on child_job.id=x.id
         where x.entry_id=p.entry_id and (x.state not in ('PLANNED','ENDED')
            or x.child_id is not null and x.child_filled is null
            or x.child_filled>0 and child_job.fill_verified_at is null))
   then return false; end if;
   if p_step='complete' then
    if closed<>j.filled then return false; end if;
    update vc_live_internal.binance_futures_positions set completed_at=now_at,reason='PROTECTION_COMPLETE',
     lease=null,lease_until=null where entry_id=p.entry_id;
   else
    if closed<=0 or closed>=j.filled or v_generation>=20 or
       (p_data->>'remaining')::numeric is distinct from j.filled-closed or
       not exists(select 1 from vc_live_internal.binance_futures_protection old_leg
        where old_leg.entry_id=p.entry_id and old_leg.generation=v_generation and old_leg.child_filled>0)
    then return false; end if;
    insert into vc_live_internal.binance_futures_protection(entry_id,kind,generation,quantity)
     values(p.entry_id,'STOP',v_generation+1,j.filled-closed),(p.entry_id,'TAKE',v_generation+1,j.filled-closed);
    update vc_live_internal.binance_futures_positions set lease=null,lease_until=null,reason='PROTECTION_RESIDUAL_REARMED',
     next_poll=clock_timestamp() where entry_id=p.entry_id;
   end if;
   return true;
  end if;
  observed:=to_timestamp((p_data->>'validUntil')::numeric/1000);
  if observed is null or observed not between now_at and now_at+interval '5 seconds'
     or p.lease_until<=observed or l.id is null then return false; end if;
  if not exists(select 1 from public.vc_live_exchange_accounts a
      where a.id=j.account_id and a.owner_id=j.owner_id and a.mode='live'
        and a.venue='binance' and a.status<>'REVOKED' and a.credential_fingerprint=j.credential_fingerprint)
  then return false; end if;
  if p_step='send' then
   if l.state<>'PLANNED' or l.quantity<>j.filled-closed
      or l.kind='TAKE' and (j.fill_verified_at is null or not exists(
       select 1 from vc_live_internal.binance_futures_protection x
        where x.entry_id=p.entry_id and x.generation=v_generation and x.kind='STOP' and x.state='OPEN' and x.venue_status='NEW')) then return false; end if;
   amount:=(p_data->>'trigger')::numeric;
   if amount is null or not (amount>0 and amount<'Infinity'::numeric) or l.kind='STOP' and amount<>j.stop_price
   then return false; end if;
   update vc_live_internal.binance_futures_protection set state='SENDING',trigger=amount,attempt_lease=p.lease where id=l.id;
  else
   if l.state<>'OPEN' or l.venue_status<>'NEW' or closed<=0
     or (p_data->>'remaining')::numeric is distinct from j.filled-closed
     or not exists(select 1 from vc_live_internal.binance_futures_protection x
         where x.entry_id=p.entry_id and x.generation=v_generation and x.child_filled>0)
   then return false; end if;
   update vc_live_internal.binance_futures_protection set state='CANCELLING',attempt_lease=p.lease where id=l.id;
  end if;
  return true;

 elsif p_step='observe' then
  v_state:=p_data->>'status'; v_id:=p_data->>'venueId'; child:=p_data->>'childId';
  if l.id is null or l.state not in ('SENDING','OPEN','CANCELLING')
    or v_state is null or v_state not in ('NEW','TRIGGERING','TRIGGERED','CANCELED','EXPIRED','REJECTED','FINISHED')
    or v_id is null or v_id !~ '^[1-9][0-9]{0,23}$' or l.venue_id is not null and l.venue_id<>v_id
    or child is not null and child !~ '^[1-9][0-9]{0,23}$' or l.child_id is not null and l.child_id is distinct from child
    or v_state='NEW' and (child is not null or l.venue_status in ('TRIGGERING','TRIGGERED'))
    or v_state='FINISHED' and child is null then return false; end if;
  update vc_live_internal.binance_futures_protection set venue_id=v_id,child_id=child,venue_status=v_state,attempt_lease=null,
    state=case when v_state in ('CANCELED','EXPIRED','REJECTED','FINISHED') then 'ENDED' else 'OPEN' end
   where id=l.id;
  v_reason:=case when v_state in ('EXPIRED','REJECTED') then 'PROTECTION_VENUE_REJECTED' else 'PROTECTION_RECONCILED' end;

 elsif p_step='child' then
  amount:=(p_data->>'filled')::numeric;
  if l.id is null or l.state<>'ENDED' or l.child_filled is not null or l.child_id is null
     or l.child_id is distinct from p_data->>'childId' or amount is null or not (amount>=0 and amount<=least(l.quantity,j.filled-closed))
  then return false; end if;
  if amount>0 then
   -- This terminal reconciliation job feeds the existing signed fill and PnL ledger.
   insert into vc_live_internal.perpetual_jobs
    (id,owner_id,account_id,venue,base,decision_id,account_version,credential_fingerprint,side,action,
     quantity,limit_price,leverage,max_notional,max_loss,expires_at,state,exchange_order_id,filled,
     bot_run_id,bot_revision,bot_strategy_version,dispatched_strategy)
   values(l.id,j.owner_id,j.account_id,j.venue,j.base,l.id,j.account_version,j.credential_fingerprint,
    case j.side when 'BUY' then 'SELL' else 'BUY' end,'CLOSE',l.quantity,l.trigger,j.leverage,
    j.max_notional,j.max_loss,j.expires_at,case when amount=l.quantity then 'FILLED' else 'PARTIAL_CANCELLED' end,
    l.child_id,amount,j.bot_run_id,j.bot_revision,j.bot_strategy_version,j.dispatched_strategy);
  end if;
  update vc_live_internal.binance_futures_protection set child_filled=amount where id=l.id;
  v_reason:='PROTECTION_CHILD_RECONCILED';

 elsif p_step='defer' then
  v_reason:=p_data->>'reason';
  if v_reason is null or v_reason !~ '^PROTECTION_[A-Z_]{1,48}$' then return false; end if;
  if p_data ? 'unsent' and l.attempt_lease is distinct from p.lease then return false; end if;
  if p_data->>'unsent'='send' and l.state='SENDING' then
   update vc_live_internal.binance_futures_protection set state='PLANNED',trigger=null,attempt_lease=null where id=l.id;
  elsif p_data->>'unsent'='cancel' and l.state='CANCELLING' then
   update vc_live_internal.binance_futures_protection set state='OPEN',attempt_lease=null where id=l.id;
  end if;
 else
  return false;
 end if;
 update vc_live_internal.binance_futures_positions set lease=null,lease_until=null,
   reason=v_reason,next_poll=clock_timestamp()+
    case when p_step='defer' then interval '10 seconds' else interval '1 second' end where entry_id=p.entry_id;
 return true;
exception when invalid_text_representation or numeric_value_out_of_range or datetime_field_overflow
  or check_violation or unique_violation then return false;
end;
$$;

create or replace function vc_live_internal.read_managed_futures_ledger(p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',j.id,'accountId',j.account_id,'strategy',coalesce(j.dispatched_strategy,b.strategy),
   'venue',j.venue,'instrument',j.base||'USDT',
   'side',j.side,'action',j.action,'state',j.state,'filled',trim_scale(j.filled)::text,
   'orderId',j.exchange_order_id,'updatedAt',j.updated_at,'fillVerifiedAt',j.fill_verified_at,
    'realizedPnl',settled.pnl,'fees',settled.fees,
   'positionProtection',case when p.entry_id is null then null else jsonb_build_object(
     'status',p.reason,'settledAt',p.completed_at,'legs',leg_state.legs) end) order by j.updated_at desc,j.id),'[]'::jsonb)
 from (select * from vc_live_internal.perpetual_jobs where owner_id=p_owner
         and bot_run_id is not null order by updated_at desc,id limit 100) j
 join vc_live_internal.live_bot_runs b on b.id=j.bot_run_id and b.owner_id=p_owner
 left join vc_live_internal.binance_futures_positions p on p.entry_id=j.id and p.account_id=j.account_id
 left join lateral (
   select jsonb_agg(jsonb_build_object('type',l.kind,'status',l.state,'venueStatus',l.venue_status,
     'triggerPrice',trim_scale(l.trigger)::text,'venueOrderId',l.venue_id,'generation',l.generation,
     'quantity',trim_scale(l.quantity)::text) order by l.generation,l.kind) legs
   from vc_live_internal.binance_futures_protection l where l.entry_id=p.entry_id
 ) leg_state on p.entry_id is not null
 left join lateral (
   select trim_scale(sum(t.pnl))::text pnl,
     jsonb_object_agg(t.fee_asset,trim_scale(t.fee)::text) fees
   from (select fee_asset,sum(pnl) pnl,sum(fee) fee
     from vc_live_internal.binance_futures_fills f
     where f.job_id=j.id group by fee_asset) t
 ) settled on j.fill_verified_at is not null
$$;

create function public.vc_live_take_futures_protection()
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.take_futures_protection()
$$;
create function public.vc_live_update_futures_protection(p_entry uuid,p_lease uuid,p_step text,p_data jsonb)
returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.update_futures_protection($1,$2,$3,$4)
$$;
do $$
declare signature text;
begin
 foreach signature in array array[
  'vc_live_internal.snapshot_futures_protection()','vc_live_internal.start_futures_protection()',
  'vc_live_internal.keep_protection_credentials()','vc_live_internal.keep_protection_run()',
  'vc_live_internal.take_futures_protection()','vc_live_internal.update_futures_protection(uuid,uuid,text,jsonb)',
  'public.vc_live_take_futures_protection()','public.vc_live_update_futures_protection(uuid,uuid,text,jsonb)'
 ] loop
  execute 'revoke all on function '||signature||' from public,anon,authenticated,service_role';
  if signature ~ '(take|update)_futures_protection' then
   execute 'grant execute on function '||signature||' to service_role';
  end if;
 end loop;
end;
$$;
commit;
