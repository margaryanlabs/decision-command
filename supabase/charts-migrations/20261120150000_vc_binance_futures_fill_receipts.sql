begin;

alter table vc_live_internal.perpetual_jobs
 add column fill_poll_after timestamptz not null default clock_timestamp(),
 add column fill_lease uuid,
 add column fill_verified_at timestamptz,
 add column dispatched_strategy text;

create function vc_live_internal.snapshot_futures_strategy()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.state='DISPATCHING' and old.state<>'DISPATCHING' then
  select strategy into new.dispatched_strategy from vc_live_internal.live_bot_runs
   where id=new.bot_run_id and owner_id=new.owner_id and revision=new.bot_revision;
 end if;
 return new;
end;
$$;
revoke all on function vc_live_internal.snapshot_futures_strategy() from public,anon,authenticated,service_role;
create trigger vc_perp_snapshot_strategy before update of state on vc_live_internal.perpetual_jobs
 for each row execute function vc_live_internal.snapshot_futures_strategy();

create function vc_live_internal.keep_binance_fill_key()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (new.status='REVOKED' or (new.credential_fingerprint,new.encrypted_credentials)
       is distinct from (old.credential_fingerprint,old.encrypted_credentials))
  and exists(select 1 from vc_live_internal.perpetual_jobs where account_id=old.id and venue='binance'
    and state in ('FILLED','PARTIAL_CANCELLED') and filled>0 and bot_run_id is not null and fill_verified_at is null)
 then raise exception 'FUTURES_FILL_RECONCILIATION_REQUIRED' using errcode='23514'; end if;
 return new;
end;
$$;
revoke all on function vc_live_internal.keep_binance_fill_key() from public,anon,authenticated,service_role;
create trigger vc_keep_binance_fill_key before update on public.vc_live_exchange_accounts
 for each row execute function vc_live_internal.keep_binance_fill_key();

create table vc_live_internal.binance_futures_fills (
 job_id uuid not null references vc_live_internal.perpetual_jobs(id),
 account_id uuid not null references public.vc_live_exchange_accounts(id),
 instrument text not null,
 fill_id text not null check (fill_id ~ '^[1-9][0-9]{0,23}$'),
 filled_at timestamptz not null,
 quantity numeric(32,18) not null check (quantity>0 and isfinite(filled_at)),
 price numeric(32,18) not null check (price>0),
 quote numeric(32,18) not null check (quote>0),
 pnl numeric(32,18) not null,
 fee numeric(32,18) not null,
 fee_asset text not null check (fee_asset ~ '^[A-Z0-9]{1,16}$'),
 primary key (job_id,fill_id),
 unique (account_id,instrument,fill_id)
);
alter table vc_live_internal.binance_futures_fills enable row level security;
revoke all on vc_live_internal.binance_futures_fills from public,anon,authenticated,service_role;
create index vc_perp_fill_poll on vc_live_internal.perpetual_jobs(fill_poll_after,id)
 where venue='binance' and state in ('FILLED','PARTIAL_CANCELLED') and filled>0
 and bot_run_id is not null and fill_verified_at is null;

create function vc_live_internal.take_binance_futures_fills()
returns jsonb language plpgsql security definer set search_path='' as $$
declare j vc_live_internal.perpetual_jobs%rowtype;
begin
 select * into j from vc_live_internal.perpetual_jobs
  where venue='binance' and state in ('FILLED','PARTIAL_CANCELLED') and filled>0
  and exchange_order_id ~ '^[1-9][0-9]{0,23}$' and bot_run_id is not null
  and fill_verified_at is null and fill_poll_after<=clock_timestamp()
  order by fill_poll_after,id for update skip locked limit 1;
 if not found then return null; end if;
 update vc_live_internal.perpetual_jobs set fill_poll_after=clock_timestamp()+interval '60 seconds',
  fill_lease=gen_random_uuid() where id=j.id returning * into j;
 return jsonb_build_object('id',j.id,'ownerId',j.owner_id,'accountId',j.account_id,
  'fingerprint',j.credential_fingerprint,'lease',j.fill_lease,'instrument',j.base||'USDT',
  'orderId',j.exchange_order_id,'quantity',trim_scale(j.filled)::text,'side',j.side);
end;
$$;

create function vc_live_internal.save_binance_futures_fills(p_job uuid,p_lease uuid,p_fills jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare j vc_live_internal.perpetual_jobs%rowtype;
 total numeric;
begin
 select * into j from vc_live_internal.perpetual_jobs
  where id=p_job and fill_lease=p_lease and fill_poll_after>clock_timestamp()
   and fill_verified_at is null and venue='binance' and state in ('FILLED','PARTIAL_CANCELLED')
   and filled>0 and bot_run_id is not null for update;
 if not found or jsonb_typeof(p_fills) is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_fills) not between 1 and 1000 then return false; end if;
 if exists (select 1 from jsonb_array_elements(p_fills) f
  where jsonb_typeof(f->'stamp') is distinct from 'number' or (f->>'stamp') !~ '^[1-9][0-9]{0,13}$'
   or not coalesce(f->>'id' ~ '^[1-9][0-9]{0,23}$',false)
   or not coalesce(f->>'feeAsset' ~ '^[A-Z0-9]{1,16}$',false)
   or exists(select 1 from unnest(array['quantity','price','quote','pnl','fee']) k
    where jsonb_typeof(f->k) is distinct from 'string'
      or (f->>k) !~ '^-?[0-9]{1,14}(\.[0-9]{1,18})?$')) then return false; end if;
 select sum((f->>'quantity')::numeric) into total from jsonb_array_elements(p_fills) f;
 if total is distinct from j.filled then return false; end if;
 insert into vc_live_internal.binance_futures_fills
  (job_id,account_id,instrument,fill_id,filled_at,quantity,price,quote,pnl,fee,fee_asset)
 select j.id,j.account_id,j.base||'USDT',f->>'id',to_timestamp((f->>'stamp')::numeric/1000),
  (f->>'quantity')::numeric,(f->>'price')::numeric,(f->>'quote')::numeric,(f->>'pnl')::numeric,
  (f->>'fee')::numeric,f->>'feeAsset' from jsonb_array_elements(p_fills) f;
 if exists(select 1 from vc_live_internal.binance_futures_fills
   where job_id=j.id and filled_at>clock_timestamp()+interval '1 second') then
  raise check_violation;
 end if;
 update vc_live_internal.perpetual_jobs set fill_verified_at=clock_timestamp(),fill_lease=null where id=j.id;
 return true;
exception when check_violation or unique_violation or numeric_value_out_of_range then return false;
end;
$$;

create function vc_live_internal.read_managed_futures_ledger(p_owner uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',j.id,'accountId',j.account_id,'strategy',coalesce(j.dispatched_strategy,b.strategy),
   'venue',j.venue,'instrument',j.base||'USDT',
   'side',j.side,'action',j.action,'state',j.state,'filled',trim_scale(j.filled)::text,
   'orderId',j.exchange_order_id,'updatedAt',j.updated_at,'fillVerifiedAt',j.fill_verified_at,
   'realizedPnl',settled.pnl,'fees',settled.fees) order by j.updated_at desc,j.id),'[]'::jsonb)
 from (select * from vc_live_internal.perpetual_jobs where owner_id=p_owner
         and bot_run_id is not null order by updated_at desc,id limit 100) j
 join vc_live_internal.live_bot_runs b on b.id=j.bot_run_id and b.owner_id=p_owner
 left join lateral (
   select trim_scale(sum(t.pnl))::text pnl,
     jsonb_object_agg(t.fee_asset,trim_scale(t.fee)::text) fees
   from (select fee_asset,sum(pnl) pnl,sum(fee) fee
     from vc_live_internal.binance_futures_fills f
     where f.job_id=j.id group by fee_asset) t
 ) settled on j.fill_verified_at is not null
$$;

create function public.vc_live_take_binance_futures_fills()
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.take_binance_futures_fills()
$$;
create function public.vc_live_save_binance_futures_fills(p_job uuid,p_lease uuid,p_fills jsonb)
returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.save_binance_futures_fills($1,$2,$3)
$$;
create function public.vc_live_read_managed_futures_ledger(p_owner uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.read_managed_futures_ledger($1)
$$;

do $$
declare fn text;
begin
 foreach fn in array array[
   'vc_live_internal.take_binance_futures_fills()','public.vc_live_take_binance_futures_fills()',
   'vc_live_internal.save_binance_futures_fills(uuid,uuid,jsonb)','public.vc_live_save_binance_futures_fills(uuid,uuid,jsonb)',
   'vc_live_internal.read_managed_futures_ledger(uuid)','public.vc_live_read_managed_futures_ledger(uuid)'
 ] loop
  execute 'revoke all on function '||fn||' from public,anon,authenticated,service_role';
  execute 'grant execute on function '||fn||' to service_role';
 end loop;
end;
$$;
commit;
