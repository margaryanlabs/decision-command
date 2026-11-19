begin;
-- Operator/strategy-service queue. No browser or PostgREST insert path.
create table if not exists vc_live_internal.perpetual_jobs (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 account_id uuid not null,
 venue text not null check(venue in ('binance','bybit','okx')),
 base text not null check(base in ('BTC','ETH','SOL')),
 decision_id uuid not null,
 account_version timestamptz not null check(isfinite(account_version)),
 credential_fingerprint text not null check(credential_fingerprint ~ '^[a-f0-9]{64}$'),
 side text not null check(side in ('BUY','SELL')),
 action text not null check(action in ('OPEN','CLOSE')),
 quantity numeric(32,18) not null check(quantity>0 and quantity<'Infinity'::numeric),
 limit_price numeric(32,18) not null check(limit_price>0 and limit_price<'Infinity'::numeric),
 stop_price numeric(32,18) check(stop_price>0 and stop_price<'Infinity'::numeric),
 leverage integer not null check(leverage between 1 and 125),
 max_notional numeric(32,18) not null check(max_notional>0 and max_notional<'Infinity'::numeric),
 max_loss numeric(32,18) not null check(max_loss>0 and max_loss<'Infinity'::numeric),
 expires_at timestamptz not null check(isfinite(expires_at)),
 dispatch_authorized boolean not null default false,
 state text not null default 'QUEUED' check(state in
  ('QUEUED','CLAIMED','CHECKED','BLOCKED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL',
   'FILLED','PARTIAL_CANCELLED','CANCELLED','REJECTED')),
 lease_token uuid,
 lease_until timestamptz,
 next_poll timestamptz not null default clock_timestamp(),
 exchange_order_id text,
 filled numeric(32,18) not null default 0 check(filled>=0 and filled<=quantity),
 updated_at timestamptz not null default clock_timestamp(),
 reason text,
 foreign key(account_id,owner_id) references public.vc_live_exchange_accounts(id,owner_id),
 unique(account_id,decision_id),
 check((action='OPEN' and stop_price is not null) or (action='CLOSE' and stop_price is null))
);
create unique index if not exists vc_perp_one_unsettled_account
 on vc_live_internal.perpetual_jobs(account_id)
 where state in ('QUEUED','CLAIMED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL');
alter table vc_live_internal.perpetual_jobs enable row level security;
revoke all on vc_live_internal.perpetual_jobs from public,anon,authenticated,service_role;

-- Pause remains available. Preserve credentials needed to reconcile a
-- possibly sent order even if the legacy Spot revocation path is called.
create or replace function vc_live_internal.protect_perpetual_reconciliation_keys()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.credential_fingerprint,new.encrypted_credentials,new.mode,new.venue,new.owner_id)
    is distinct from (old.credential_fingerprint,old.encrypted_credentials,old.mode,old.venue,old.owner_id)
    and exists(select 1 from vc_live_internal.perpetual_jobs j where j.account_id=old.id
      and j.state in ('DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL'))
 then raise exception 'PERPETUAL_RECONCILIATION_REQUIRED'; end if;
 return new;
end;
$$;
revoke all on function vc_live_internal.protect_perpetual_reconciliation_keys()
 from public,anon,authenticated,service_role;
drop trigger if exists vc_protect_perpetual_reconciliation_keys on public.vc_live_exchange_accounts;
create trigger vc_protect_perpetual_reconciliation_keys
 before update on public.vc_live_exchange_accounts for each row
 execute function vc_live_internal.protect_perpetual_reconciliation_keys();

create or replace function vc_live_internal.perp_take_job()
returns jsonb language plpgsql security definer set search_path='' as $$
declare job vc_live_internal.perpetual_jobs%rowtype;
begin
 select * into job from vc_live_internal.perpetual_jobs
  where state in ('QUEUED','CLAIMED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL')
   and next_poll<=clock_timestamp() and (lease_until is null or lease_until<clock_timestamp())
  order by next_poll,id for update skip locked limit 1;
 if not found then return null; end if;
 update vc_live_internal.perpetual_jobs set
  state=case when job.state='QUEUED' then 'CLAIMED' else job.state end,
  lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '30 seconds',
  updated_at=clock_timestamp()
  where id=job.id returning * into job;
 return jsonb_build_object('id',job.id,'leaseToken',job.lease_token,'state',job.state,
  'ownerId',job.owner_id,'accountId',job.account_id,'venue',job.venue,'base',job.base,
  'fingerprint',job.credential_fingerprint,'exchangeOrderId',job.exchange_order_id,
  'intent',jsonb_build_object('clientId',replace(job.id::text,'-',''),
   'instrument',case when job.venue='okx' then job.base||'-USDT-SWAP' else job.base||'USDT' end,
   'side',job.side,'action',job.action,'quantity',trim_scale(job.quantity)::text,
   'limitPrice',trim_scale(job.limit_price)::text,'stopPrice',trim_scale(job.stop_price)::text,
   'leverage',job.leverage,'maxNotional',trim_scale(job.max_notional)::text,'maxLoss',trim_scale(job.max_loss)::text,
   'expiresAt',floor(extract(epoch from job.expires_at)*1000)));
end;
$$;

create or replace function vc_live_internal.perp_update_job(
 p_id uuid,p_lease uuid,p_step text,p_observation jsonb
) returns boolean language plpgsql security definer set search_path='' as $$
declare j vc_live_internal.perpetual_jobs%rowtype;
 a public.vc_live_exchange_accounts%rowtype;
 v_state text;
 v_id text;
 v_filled numeric;
 v_reason text;
 v_valid_until timestamptz;
begin
 select * into j from vc_live_internal.perpetual_jobs
  where id=p_id and lease_token=p_lease and lease_until>clock_timestamp() for update;
 if not found then return false; end if;
 if p_step='dispatch' then
  if j.state<>'CLAIMED' or not j.dispatch_authorized or j.venue<>'binance'
     or j.expires_at<=clock_timestamp() or jsonb_typeof(p_observation->'validUntil') is distinct from 'number'
  then return false; end if;
  v_valid_until:=to_timestamp((p_observation->>'validUntil')::numeric/1000);
  if v_valid_until<=clock_timestamp() or v_valid_until>clock_timestamp()+interval '5 seconds' then return false; end if;
  select * into a from public.vc_live_exchange_accounts where id=j.account_id and owner_id=j.owner_id for update;
  if not found or a.mode<>'live' or a.status<>'LIVE_APPROVED' or a.venue<>j.venue
     or a.credential_fingerprint<>j.credential_fingerprint or a.updated_at<>j.account_version or j.lease_until<=clock_timestamp()
     or least(j.expires_at,v_valid_until)<=clock_timestamp()
  then return false; end if;
  update vc_live_internal.perpetual_jobs set state='DISPATCHING',updated_at=clock_timestamp() where id=j.id;
  return true;
 end if;

 v_state:=p_observation->>'state';
 if p_step='prepare' and j.state='CLAIMED' and v_state in ('CHECKED','BLOCKED') then
  v_reason:=p_observation->>'reason';
  if v_reason is null or v_reason !~ '^[A-Z0-9_]{1,64}$' then return false; end if;
  update vc_live_internal.perpetual_jobs set state=v_state,reason=v_reason,
   lease_token=null,lease_until=null,updated_at=clock_timestamp() where id=j.id;
  return true;
 end if;
 if j.state not in ('DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN','PARTIAL') then return false; end if;
 if p_step='defer' then
  update vc_live_internal.perpetual_jobs set
   state=case when state='DISPATCHING' then 'UNKNOWN' else state end,
   lease_token=null,lease_until=null,updated_at=clock_timestamp(),next_poll=clock_timestamp()+interval '15 seconds'
   where id=j.id;
  return true;
 end if;
 if p_step is distinct from 'observe' or v_state is null or v_state not in
  ('ACKNOWLEDGED','OPEN','PARTIAL','FILLED','PARTIAL_CANCELLED','CANCELLED','REJECTED') then return false; end if;
 v_id:=p_observation->>'exchangeOrderId';
 if v_id is null or v_id !~ '^[0-9a-zA-Z-]{1,64}$' or
    (j.exchange_order_id is not null and j.exchange_order_id<>v_id) or
    (p_observation->>'filled') is null or (p_observation->>'filled') !~ '^[0-9]{1,14}(\.[0-9]{1,18})?$'
 then return false; end if;
 v_filled:=(p_observation->>'filled')::numeric;
 if v_filled<j.filled or v_filled>j.quantity or
    (v_state in ('ACKNOWLEDGED','OPEN','CANCELLED','REJECTED') and v_filled<>0) or
    (v_state in ('PARTIAL','PARTIAL_CANCELLED') and (v_filled=0 or v_filled=j.quantity)) or
    (v_state='FILLED' and v_filled<>j.quantity) or
    (v_state='ACKNOWLEDGED' and j.state<>'DISPATCHING') then return false; end if;
 update vc_live_internal.perpetual_jobs set state=v_state,exchange_order_id=v_id,filled=v_filled,
  lease_token=null,lease_until=null,updated_at=clock_timestamp(),next_poll=clock_timestamp()+interval '5 seconds'
  where id=j.id;
 return true;
end;
$$;
create or replace function public.vc_perp_take_job()
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.perp_take_job();
$$;
create or replace function public.vc_perp_update_job(p_id uuid,p_lease uuid,p_step text,p_observation jsonb)
returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.perp_update_job($1,$2,$3,$4);
$$;
do $$
declare signature text;
begin
 foreach signature in array array[
  'vc_live_internal.perp_take_job()','public.vc_perp_take_job()',
  'vc_live_internal.perp_update_job(uuid,uuid,text,jsonb)','public.vc_perp_update_job(uuid,uuid,text,jsonb)'
 ] loop
  execute 'revoke all on function '||signature||' from public,anon,authenticated,service_role';
  execute 'grant execute on function '||signature||' to service_role';
 end loop;
end;
$$;
commit;
