-- Charts only. Prepare one approved Spot IOC limit order in the existing ledger.
-- Until the signed dispatcher and its risk checks are certified, LIVE may never
-- enter DISPATCHING. Apply first to isolated QA with the Charts ledger baseline.
begin;

do $$
begin
 if to_regclass('public.vc_live_exchange_accounts') is null or
    to_regclass('public.vc_live_order_intents') is null or
    to_regclass('public.vc_live_exchange_incidents') is null then
  raise exception 'Charts Exchange Command baseline is missing';
 end if;
end;
$$;

-- Only a privileged operator can record owner consent or revoke it. Bind the
-- approval to the exact account version and immutable single-order identity.
create schema if not exists vc_live_internal;
revoke all on schema vc_live_internal from public,anon,authenticated,service_role;
grant usage on schema vc_live_internal to service_role;

create table if not exists vc_live_internal.spot_pilot_approvals (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 account_id uuid not null,
 venue text not null check(venue in ('binance','bybit','okx')),
 credential_fingerprint text not null check(credential_fingerprint ~ '^[a-f0-9]{64}$'),
 account_updated_at timestamptz not null check(isfinite(account_updated_at)),
 decision_id uuid not null,
 client_order_id text not null check(client_order_id ~ '^veto_[A-Za-z0-9_-]{8,24}$'),
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 side text not null check(side in ('BUY','SELL')),
 quantity numeric not null check(quantity between 0.00000001 and 999999999999.99999999 and quantity=trunc(quantity,8)),
 limit_price numeric not null check(limit_price between 0.00000001 and 999999999999.99999999 and limit_price=trunc(limit_price,8)),
 max_notional_usdt numeric not null check(max_notional_usdt between 5 and 25 and
  ceil(quantity*limit_price*100000000)/100000000 between 5 and max_notional_usdt and quantity*limit_price>=5),
 owner_consent_ref text not null check(length(btrim(owner_consent_ref)) between 1 and 160),
 operator_ref text not null check(length(btrim(operator_ref)) between 1 and 160),
 approved_at timestamptz not null default clock_timestamp() check(isfinite(approved_at)),
 expires_at timestamptz not null check(isfinite(expires_at) and
  expires_at>approved_at and expires_at<=approved_at+interval '15 minutes'),
 revoked_at timestamptz check(isfinite(revoked_at) and revoked_at>=approved_at),
 foreign key(account_id,owner_id) references public.vc_live_exchange_accounts(id,owner_id),
 unique(owner_id,client_order_id)
);

alter table vc_live_internal.spot_pilot_approvals enable row level security;
revoke all on vc_live_internal.spot_pilot_approvals from public,anon,authenticated,service_role;

alter table public.vc_live_order_intents add column if not exists spot_pilot_approval_id uuid
 unique references vc_live_internal.spot_pilot_approvals(id);

-- Run at the ledger boundary so a legacy RPC or direct service-role write
-- cannot reserve or dispatch a Mainnet order based on LIVE_APPROVED alone.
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
  if (new.state='DISPATCHING' and old.state<>'DISPATCHING') or
     (old.state='RESERVED' and new.state not in ('RESERVED','REJECTED')) or
     (new.spot_pilot_approval_id is not null and
       ((old.state='REJECTED' and new.state<>'REJECTED') or new.exchange_order_id is not null or
        coalesce(new.executed_quantity,0)<>0)) then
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

drop trigger if exists vc_live_spot_pilot_ledger_guard on public.vc_live_order_intents;
create trigger vc_live_spot_pilot_ledger_guard before insert or update on public.vc_live_order_intents
 for each row execute function vc_live_internal.guard_spot_pilot_ledger();
revoke all on function vc_live_internal.guard_spot_pilot_ledger() from public,anon,authenticated,service_role;

-- The trusted service supplies the already resolved owner/account and an
-- operator approval ID. All order fields are read from the protected row.
create or replace function vc_live_internal.prepare_spot_pilot_order(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid
) returns text language plpgsql security definer set search_path='' as $$
begin
 -- Resolve a lost response after commit even if the approval has since
 -- expired or been revoked. The lock also orders concurrent RPC callers
 -- before they read the receipt or try to insert a new ledger row.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 if exists(select 1 from public.vc_live_order_intents where owner_id=p_owner_id
           and account_id=p_account_id and spot_pilot_approval_id=p_approval_id) then
  return 'PILOT_ALREADY_RESERVED';
 end if;

 insert into public.vc_live_order_intents
  (owner_id,account_id,venue,mode,client_order_id,decision_id,symbol,side,
   quantity,limit_price,reserved_notional_usdt,spot_pilot_approval_id)
 select owner_id,account_id,venue,'live',client_order_id,decision_id,symbol,side,
        quantity,limit_price,ceil(quantity*limit_price*100000000)/100000000,id
 from vc_live_internal.spot_pilot_approvals
 where id=p_approval_id and owner_id=p_owner_id and account_id=p_account_id
 on conflict (owner_id,client_order_id) do nothing;
 if found then return 'RESERVED_FOR_PILOT'; end if;
 return 'SPOT_PILOT_APPROVAL_NOT_AVAILABLE';
end;
$$;
revoke all on function vc_live_internal.prepare_spot_pilot_order(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function vc_live_internal.prepare_spot_pilot_order(uuid,uuid,uuid) to service_role;

-- Supabase exposes public RPCs. Keep both privileged routines in the internal
-- schema and expose only this service-role SECURITY INVOKER entry point.
create or replace function public.vc_live_prepare_spot_pilot_order(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid
) returns text language sql security invoker set search_path='' as $$
 select vc_live_internal.prepare_spot_pilot_order(p_owner_id,p_account_id,p_approval_id);
$$;
revoke all on function public.vc_live_prepare_spot_pilot_order(uuid,uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.vc_live_prepare_spot_pilot_order(uuid,uuid,uuid) to service_role;

commit;
