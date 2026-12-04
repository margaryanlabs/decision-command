-- Charts only. Requires the reviewed Spot pilot preparation migration.
-- Installs ledger authority for one operator-approved Binance Spot IOC.
-- The SSR release gates still control access to the exchange adapter.
begin;

-- Only a privileged claim function can prove that a prepared Mainnet order
-- entered dispatch. Neither service-role DML nor a custom session GUC can
-- create a ticket in this private table.
create table if not exists vc_live_internal.spot_pilot_dispatch_claims (
 approval_id uuid primary key references vc_live_internal.spot_pilot_approvals(id),
 order_id uuid not null unique references public.vc_live_order_intents(id),
 claimed_at timestamptz not null default clock_timestamp()
);
alter table vc_live_internal.spot_pilot_dispatch_claims enable row level security;
revoke all on table vc_live_internal.spot_pilot_dispatch_claims from public,anon,authenticated,service_role;

create or replace function vc_live_internal.claim_binance_spot_pilot(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid,p_fingerprint text,p_intent jsonb
) returns text language plpgsql security definer set search_path='' as $$
declare
 account public.vc_live_exchange_accounts%rowtype;
 approval vc_live_internal.spot_pilot_approvals%rowtype;
 order_row public.vc_live_order_intents%rowtype;
 checked_at timestamptz;
begin
 if p_owner_id is null or p_account_id is null or p_approval_id is null or p_fingerprint is null
 then return 'SPOT_PILOT_APPROVAL_INVALID'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 select * into account from public.vc_live_exchange_accounts
  where id=p_account_id and owner_id=p_owner_id for update;
 if not found or account.mode<>'live' or account.status<>'LIVE_APPROVED' or account.venue<>'binance'
 then return 'ACCOUNT_PAUSED_OR_NOT_APPROVED'; end if;
 if account.credential_fingerprint<>p_fingerprint then return 'EXCHANGE_KEY_CHANGED'; end if;

 select * into order_row from public.vc_live_order_intents
  where account_id=p_account_id and owner_id=p_owner_id and spot_pilot_approval_id=p_approval_id for update;
 if not found then return 'SPOT_PILOT_RESERVATION_REQUIRED'; end if;
 if order_row.mode<>'live' or order_row.venue<>'binance' or order_row.state<>'RESERVED'
 then return 'ORDER_ALREADY_DISPATCHED_OR_TERMINAL'; end if;
 select * into approval from vc_live_internal.spot_pilot_approvals
  where id=p_approval_id and owner_id=p_owner_id and account_id=p_account_id for update;
 checked_at:=clock_timestamp();
 if not found or approval.revoked_at is not null or approval.approved_at>checked_at or
    approval.expires_at<=checked_at+interval '2 seconds' or
    approval.credential_fingerprint<>account.credential_fingerprint or approval.account_updated_at<>account.updated_at or
    p_intent is distinct from jsonb_build_object('venue',approval.venue,'mode','live',
     'symbol',approval.symbol,'side',approval.side,'quantity',approval.quantity::text,
     'limitPrice',approval.limit_price::text,'clientOrderId',approval.client_order_id,
     'decisionId',approval.decision_id,'expiresAt',floor(extract(epoch from approval.expires_at)*1000)) or
    row(approval.venue,approval.decision_id,approval.client_order_id,approval.symbol,approval.side,
        approval.quantity,approval.limit_price,ceil(approval.quantity*approval.limit_price*100000000)/100000000)
      is distinct from row(order_row.venue,order_row.decision_id,order_row.client_order_id,
        order_row.symbol,order_row.side,order_row.quantity,order_row.limit_price,order_row.reserved_notional_usdt)
 then return 'SPOT_PILOT_APPROVAL_INVALID'; end if;
 if exists(select 1 from public.vc_live_exchange_incidents
           where owner_id=p_owner_id and resolved_at is null)
 then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;
 if exists(select 1 from public.vc_live_order_intents where owner_id=p_owner_id and mode='live'
           and id<>order_row.id and state in ('RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN','OPEN','PARTIALLY_FILLED'))
 then return 'PENDING_ORDER_RECONCILIATION_REQUIRED'; end if;
 if order_row.reserved_notional_usdt + coalesce((
    select sum(other.reserved_notional_usdt)
      from vc_live_internal.spot_pilot_dispatch_claims c
      join public.vc_live_order_intents other on other.id=c.order_id
     where other.owner_id=p_owner_id
       and c.claimed_at >= (date_trunc('day',checked_at at time zone 'UTC') at time zone 'UTC')
 ),0)>100 then return 'DAILY_LIMIT'; end if;

 insert into vc_live_internal.spot_pilot_dispatch_claims(approval_id,order_id,claimed_at)
 values(p_approval_id,order_row.id,checked_at) on conflict do nothing;
 if not found then return 'ORDER_ALREADY_DISPATCHED_OR_TERMINAL'; end if;
 update public.vc_live_order_intents set state='DISPATCHING',updated_at=checked_at where id=order_row.id;
 return 'CLAIMED';
end;
$$;
revoke all on function vc_live_internal.claim_binance_spot_pilot(uuid,uuid,uuid,text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function vc_live_internal.claim_binance_spot_pilot(uuid,uuid,uuid,text,jsonb) to service_role;

create or replace function public.vc_live_claim_binance_spot_pilot(p_owner_id uuid,p_account_id uuid,p_approval_id uuid,p_fingerprint text,p_intent jsonb)
returns text language sql security invoker set search_path='' as $$
 select vc_live_internal.claim_binance_spot_pilot($1,$2,$3,$4,$5);
$$;
revoke all on function public.vc_live_claim_binance_spot_pilot(uuid,uuid,uuid,text,jsonb)
 from public,anon,authenticated,service_role;
grant execute on function public.vc_live_claim_binance_spot_pilot(uuid,uuid,uuid,text,jsonb) to service_role;

create or replace function vc_live_internal.read_binance_spot_pilot(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid
) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('venue',p.venue,'mode','live','symbol',p.symbol,'side',p.side,
   'quantity',p.quantity::text,'limitPrice',p.limit_price::text,
   'clientOrderId',p.client_order_id,'decisionId',p.decision_id,'expiresAt',p.expires_at)
 from vc_live_internal.spot_pilot_approvals p
 join public.vc_live_exchange_accounts a on a.id=p.account_id and a.owner_id=p.owner_id
 where p.owner_id=p_owner_id and p.account_id=p_account_id and p.id=p_approval_id
   and p.venue='binance' and a.venue=p.venue and a.mode='live' and a.status='LIVE_APPROVED'
   and p.credential_fingerprint=a.credential_fingerprint and p.account_updated_at=a.updated_at
   and p.approved_at<=statement_timestamp() and p.expires_at>statement_timestamp() and p.revoked_at is null
   and not exists (select 1 from public.vc_live_order_intents o where o.spot_pilot_approval_id=p.id);
$$;
revoke all on function vc_live_internal.read_binance_spot_pilot(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function vc_live_internal.read_binance_spot_pilot(uuid,uuid,uuid) to service_role;

create or replace function public.vc_live_read_binance_spot_pilot(p_owner_id uuid,p_account_id uuid,p_approval_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select vc_live_internal.read_binance_spot_pilot(p_owner_id,p_account_id,p_approval_id);
$$;
revoke all on function public.vc_live_read_binance_spot_pilot(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.vc_live_read_binance_spot_pilot(uuid,uuid,uuid) to service_role;

create or replace function vc_live_internal.guard_spot_pilot_ledger()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 approval vc_live_internal.spot_pilot_approvals%rowtype;
 checked_at timestamptz;
begin
 if tg_op='UPDATE' then
  if new.mode is distinct from old.mode and (new.mode='live' or old.mode='live') then
   raise exception 'SPOT_PILOT_IMMUTABLE_IDENTITY' using errcode='23514';
  end if;
  if new.spot_pilot_approval_id is distinct from old.spot_pilot_approval_id then
   raise exception 'SPOT_PILOT_IMMUTABLE_IDENTITY' using errcode='23514';
  end if;
  if new.mode<>'live' then return new; end if;
  if row(new.id,new.owner_id,new.account_id,new.venue,new.client_order_id,new.decision_id,
         new.symbol,new.side,new.quantity,new.limit_price,new.reserved_notional_usdt,new.created_at)
   is distinct from
     row(old.id,old.owner_id,old.account_id,old.venue,old.client_order_id,old.decision_id,
         old.symbol,old.side,old.quantity,old.limit_price,old.reserved_notional_usdt,old.created_at) then
   raise exception 'SPOT_PILOT_IMMUTABLE_IDENTITY' using errcode='23514';
  end if;
  if new.spot_pilot_approval_id is null then
   if new.state is distinct from old.state or
      new.exchange_order_id is distinct from old.exchange_order_id or
      new.executed_quantity is distinct from old.executed_quantity then
    raise exception 'MAINNET_DISPATCH_DISABLED' using errcode='23514';
   end if;
   return new;
  end if;
  if new.state='DISPATCHING' or old.state not in ('RESERVED','REJECTED') then
   if not exists(select 1 from vc_live_internal.spot_pilot_dispatch_claims c
     where c.approval_id=new.spot_pilot_approval_id and c.order_id=new.id) or
      (new.state='DISPATCHING' and old.state not in ('RESERVED','DISPATCHING')) then
    raise exception 'MAINNET_DISPATCH_DISABLED' using errcode='23514';
   end if;
  end if;
  if (new.state='RESERVED' and old.state<>'RESERVED') or
     (old.state='RESERVED' and new.state not in ('RESERVED','DISPATCHING','REJECTED')) or
     (old.state in ('REJECTED','FILLED','CANCELLED','PARTIALLY_FILLED_CANCELLED') and
       row(new.state,new.exchange_order_id,new.executed_quantity) is distinct from
       row(old.state,old.exchange_order_id,old.executed_quantity)) or
     (new.state in ('RESERVED','DISPATCHING') and
       (new.exchange_order_id is not null or coalesce(new.executed_quantity,0)<>0)) or
     (old.state='RESERVED' and new.state='REJECTED' and
       (new.exchange_order_id is not null or coalesce(new.executed_quantity,0)<>0)) then
   raise exception 'MAINNET_DISPATCH_DISABLED' using errcode='23514';
  end if;
  return new;
 end if;

 if new.mode<>'live' and new.spot_pilot_approval_id is null then return new; end if;
 if new.mode<>'live' or new.spot_pilot_approval_id is null or
    new.state is distinct from 'RESERVED' or new.exchange_order_id is not null or
    new.executed_quantity is not null then
  raise exception 'SPOT_PILOT_APPROVAL_REQUIRED' using errcode='23514';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||new.owner_id::text));
 select * into a from public.vc_live_exchange_accounts
   where id=new.account_id and owner_id=new.owner_id for update;
 if not found or a.mode<>'live' or a.status<>'LIVE_APPROVED' or a.venue<>new.venue then
  raise exception 'SPOT_PILOT_ACCOUNT_NOT_APPROVED' using errcode='23514';
 end if;
 select * into approval from vc_live_internal.spot_pilot_approvals
   where id=new.spot_pilot_approval_id and account_id=a.id and owner_id=a.owner_id for update;
 checked_at:=clock_timestamp();
 if not found or approval.revoked_at is not null or approval.approved_at>checked_at or
    approval.expires_at<=checked_at or approval.credential_fingerprint<>a.credential_fingerprint or
    approval.account_updated_at<>a.updated_at or
    row(approval.venue,approval.decision_id,approval.client_order_id,approval.symbol,approval.side,
        approval.quantity,approval.limit_price,ceil(approval.quantity*approval.limit_price*100000000)/100000000)
    is distinct from
      row(new.venue,new.decision_id,new.client_order_id,new.symbol,new.side,
          new.quantity,new.limit_price,new.reserved_notional_usdt) then
  raise exception 'SPOT_PILOT_APPROVAL_INVALID' using errcode='23514';
 end if;
 if exists(select 1 from public.vc_live_exchange_incidents
           where owner_id=new.owner_id and resolved_at is null) then
  raise exception 'UNRESOLVED_EXCHANGE_INCIDENT' using errcode='23514';
 end if;
 if exists(select 1 from public.vc_live_order_intents
           where owner_id=new.owner_id and mode='live' and client_order_id<>new.client_order_id
             and state in ('RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN','OPEN','PARTIALLY_FILLED')) then
  raise exception 'PENDING_ORDER_RECONCILIATION_REQUIRED' using errcode='23514';
 end if;
 new.created_at:=checked_at;
 new.updated_at:=checked_at;
 return new;
end;
$$;

revoke all on function vc_live_internal.guard_spot_pilot_ledger() from public,anon,authenticated,service_role;

commit;
