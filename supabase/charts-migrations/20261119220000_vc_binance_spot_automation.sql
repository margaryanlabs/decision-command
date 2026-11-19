-- Owner consent and operator release for the existing Binance Spot IOC ledger.
-- No strategy is released by this migration.
begin;

create table if not exists vc_live_internal.spot_automation_mandates (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 account_id uuid not null,
 credential_fingerprint text not null check(credential_fingerprint ~ '^[a-f0-9]{64}$'),
 product text not null check(product in ('veto','helix')),
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 max_notional integer not null check(max_notional between 5 and 25),
 daily_notional integer not null check(daily_notional between max_notional and 100),
 consented_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 foreign key(account_id,owner_id) references public.vc_live_exchange_accounts(id,owner_id)
);
create unique index if not exists vc_spot_automation_active_mandate
 on vc_live_internal.spot_automation_mandates(account_id) where revoked_at is null;

create table if not exists vc_live_internal.spot_automation_releases (
 mandate_id uuid primary key references vc_live_internal.spot_automation_mandates(id),
 strategy_version text not null check(strategy_version ~ '^[A-Za-z0-9._-]{1,80}$'),
 account_updated_at timestamptz not null check(isfinite(account_updated_at)),
 operator_ref text not null check(length(btrim(operator_ref)) between 1 and 160),
 expires_at timestamptz not null check(isfinite(expires_at)),
 revoked_at timestamptz
);
alter table vc_live_internal.spot_automation_mandates enable row level security;
alter table vc_live_internal.spot_automation_releases enable row level security;
revoke all on vc_live_internal.spot_automation_mandates,vc_live_internal.spot_automation_releases
 from public,anon,authenticated,service_role;

alter table vc_live_internal.spot_pilot_approvals
 add column if not exists automation_mandate_id uuid references vc_live_internal.spot_automation_mandates(id),
 add column if not exists automation_strategy_version text;
create unique index if not exists vc_spot_automation_one_order_per_decision
 on vc_live_internal.spot_pilot_approvals(owner_id,decision_id) where automation_mandate_id is not null;

create or replace function vc_live_internal.enroll_binance_spot_automation(
 p_owner_id uuid,p_ciphertext text,p_fingerprint text,p_product text,p_symbol text,
 p_max integer,p_daily integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 m vc_live_internal.spot_automation_mandates%rowtype;
begin
 if p_owner_id is null or p_ciphertext is null or length(p_ciphertext) not between 60 and 2000
 or p_fingerprint is null or p_fingerprint !~ '^[a-f0-9]{64}$'
 or p_product is null or p_product not in ('veto','helix')
 or p_symbol is null or p_symbol not in ('BTCUSDT','ETHUSDT','SOLUSDT')
 or p_max is null or p_daily is null or p_max not between 5 and 25 or p_daily not between p_max and 100
 then return jsonb_build_object('code','INVALID_AUTOMATION_TERMS'); end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 select * into a from public.vc_live_exchange_accounts
 where owner_id=p_owner_id and venue='binance' and mode='live' for update;
 if found then
  if a.status<>'REVOKED' then return jsonb_build_object('code','MAINNET_CONNECTION_EXISTS'); end if;
  update vc_live_internal.spot_automation_mandates set revoked_at=clock_timestamp()
   where account_id=a.id and revoked_at is null;
  update public.vc_live_exchange_accounts set status='LIVE_PENDING',updated_at=clock_timestamp(),
   encrypted_credentials=p_ciphertext,credential_fingerprint=p_fingerprint where id=a.id returning * into a;
 else
  insert into public.vc_live_exchange_accounts(owner_id,venue,mode,status,encrypted_credentials,credential_fingerprint)
   values(p_owner_id,'binance','live','LIVE_PENDING',p_ciphertext,p_fingerprint) returning * into a;
 end if;
 insert into vc_live_internal.spot_automation_mandates
  (owner_id,account_id,credential_fingerprint,product,symbol,max_notional,daily_notional)
  values(p_owner_id,a.id,p_fingerprint,p_product,p_symbol,p_max,p_daily) returning * into m;
 return jsonb_build_object('code','CONSENT_RECORDED','accountId',m.account_id,'mandateId',m.id);
end;
$$;

create or replace function vc_live_internal.stop_binance_spot_automation(p_owner_id uuid,p_account_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 update vc_live_internal.spot_automation_mandates
  set revoked_at=clock_timestamp()
  where owner_id=p_owner_id and account_id=p_account_id and revoked_at is null;
 return found or exists(select 1 from vc_live_internal.spot_automation_mandates
   where owner_id=p_owner_id and account_id=p_account_id);
end;
$$;

create or replace function vc_live_internal.read_binance_spot_automation(p_owner_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('accountId',m.account_id,'product',m.product,'symbol',m.symbol,
  'maxNotional',m.max_notional,'dailyNotional',m.daily_notional,
  'status',case when m.revoked_at is not null or a.status in ('PAUSED','REVOKED')
                   or a.credential_fingerprint<>m.credential_fingerprint then 'STOPPED'
           else 'CONSENT_RECORDED' end)
 from vc_live_internal.spot_automation_mandates m
 join public.vc_live_exchange_accounts a on a.id=m.account_id and a.owner_id=m.owner_id
 where m.owner_id=p_owner_id
 order by m.consented_at desc,m.id desc limit 1;
$$;

-- A versioned, short-lived strategy signal originates from the trusted worker.
-- The operator release, owner mandate, and account version remain independent.
create or replace function vc_live_internal.authorize_binance_spot_automation(
 p_account_id uuid,p_strategy_version text,p_decision_id uuid,p_observed_at timestamptz,
 p_symbol text,p_side text,p_quantity numeric,p_limit_price numeric
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 m vc_live_internal.spot_automation_mandates%rowtype;
 r vc_live_internal.spot_automation_releases%rowtype;
 p vc_live_internal.spot_pilot_approvals%rowtype;
 now_at timestamptz;
begin
 select * into a from public.vc_live_exchange_accounts where id=p_account_id;
 if not found then return null; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||a.owner_id::text));
 select * into a from public.vc_live_exchange_accounts where id=p_account_id for update;
 if not found or a.venue<>'binance' or a.mode<>'live' or a.status<>'LIVE_APPROVED' then return null; end if;
 select * into m from vc_live_internal.spot_automation_mandates where account_id=a.id
  and revoked_at is null and owner_id=a.owner_id and credential_fingerprint=a.credential_fingerprint;
 if not found or m.symbol is distinct from p_symbol then return null; end if;
 select * into r from vc_live_internal.spot_automation_releases
  where mandate_id=m.id and strategy_version=p_strategy_version and revoked_at is null
   and account_updated_at=a.updated_at for share;
 now_at:=clock_timestamp();
 if not found or r.expires_at<=now_at+interval '15 seconds'
 or p_decision_id is null or p_observed_at is null or p_observed_at>now_at
 or p_observed_at<now_at-interval '30 seconds'
 or p_side is null or p_side not in ('BUY','SELL')
 or p_quantity is null or p_quantity not between 0.00000001 and 999999999999.99999999
 or p_limit_price is null or p_limit_price not between 0.00000001 and 999999999999.99999999
 or p_quantity<>trunc(p_quantity,8) or p_limit_price<>trunc(p_limit_price,8)
 or p_quantity*p_limit_price not between 5 and m.max_notional
 then return null; end if;
 insert into vc_live_internal.spot_pilot_approvals
  (owner_id,account_id,venue,credential_fingerprint,account_updated_at,decision_id,client_order_id,
   symbol,side,quantity,limit_price,max_notional_usdt,owner_consent_ref,operator_ref,
   approved_at,expires_at,automation_mandate_id,automation_strategy_version)
 values(a.owner_id,a.id,'binance',a.credential_fingerprint,a.updated_at,p_decision_id,
  'veto_'||substr(replace(gen_random_uuid()::text,'-',''),1,24),p_symbol,p_side,
  p_quantity,p_limit_price,m.max_notional,m.id::text,r.operator_ref,now_at,
  least(r.expires_at,p_observed_at+interval '45 seconds'),m.id,p_strategy_version)
 on conflict do nothing returning * into p;
 if not found then return null; end if;
 return jsonb_build_object('ownerId',a.owner_id,'approvalId',p.id,'product',m.product);
end;
$$;

-- The underlying ledger claim already serializes the owner. Recheck consent
-- and limits at the irreversible claim boundary, after network preflight.
create or replace function vc_live_internal.guard_spot_automation_claim()
returns trigger language plpgsql security definer set search_path='' as $$
declare
 p vc_live_internal.spot_pilot_approvals%rowtype;
 m vc_live_internal.spot_automation_mandates%rowtype;
 position_quantity numeric;
begin
 select * into p from vc_live_internal.spot_pilot_approvals where id=new.approval_id;
 if p.automation_mandate_id is null then return new; end if;
 select * into m from vc_live_internal.spot_automation_mandates
 where id=p.automation_mandate_id and owner_id=p.owner_id and account_id=p.account_id
 and revoked_at is null and credential_fingerprint=p.credential_fingerprint and symbol=p.symbol;
 if not found or not exists (
  select 1 from vc_live_internal.spot_automation_releases r where r.mandate_id=m.id
   and r.revoked_at is null and r.expires_at>clock_timestamp()+interval '2 seconds'
   and r.account_updated_at=p.account_updated_at and r.strategy_version=p.automation_strategy_version
  for share
 ) then raise exception 'AUTOMATION_NOT_AUTHORIZED' using errcode='23514'; end if;
 if ceil(p.quantity*p.limit_price*100000000)/100000000 + coalesce((
  select sum(o.reserved_notional_usdt) from vc_live_internal.spot_pilot_dispatch_claims c
  join public.vc_live_order_intents o on o.id=c.order_id
  where o.owner_id=p.owner_id
    and c.claimed_at >= (date_trunc('day',new.claimed_at at time zone 'UTC') at time zone 'UTC')
 ),0)>m.daily_notional
 then raise exception 'AUTOMATION_DAILY_LIMIT' using errcode='23514'; end if;
 -- Track confirmed fills separately from exchange holdings and manual orders.
 -- The one-position rule avoids unattended scaling and borrowing inventory.
 select coalesce(sum(case when o.side='BUY' then o.executed_quantity
                         else -o.executed_quantity end),0) into position_quantity
  from public.vc_live_order_intents o
  join vc_live_internal.spot_pilot_approvals previous on previous.id=o.spot_pilot_approval_id
 where o.account_id=p.account_id and o.owner_id=p.owner_id and o.symbol=p.symbol
  and previous.automation_mandate_id=m.id
  and o.state in ('FILLED','PARTIALLY_FILLED_CANCELLED');
 if (p.side='BUY' and position_quantity<>0) or
    (p.side='SELL' and position_quantity<p.quantity)
 then raise exception 'AUTOMATION_POSITION_LIMIT' using errcode='23514'; end if;

 return new;
end;
$$;

drop trigger if exists vc_spot_automation_claim_guard on vc_live_internal.spot_pilot_dispatch_claims;
create trigger vc_spot_automation_claim_guard before insert on vc_live_internal.spot_pilot_dispatch_claims
 for each row execute function vc_live_internal.guard_spot_automation_claim();
revoke all on function vc_live_internal.guard_spot_automation_claim() from public,anon,authenticated,service_role;

create or replace function vc_live_internal.read_binance_spot_pilot(
 p_owner_id uuid,p_account_id uuid,p_approval_id uuid
) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('venue',p.venue,'mode','live','symbol',p.symbol,'side',p.side,
   'quantity',p.quantity::text,'limitPrice',p.limit_price::text,
   'clientOrderId',p.client_order_id,'decisionId',p.decision_id,'expiresAt',p.expires_at)
   || case when p.automation_mandate_id is null then '{}'::jsonb
           else jsonb_build_object('automationMandateId',p.automation_mandate_id) end
 from vc_live_internal.spot_pilot_approvals p
 join public.vc_live_exchange_accounts a on a.id=p.account_id and a.owner_id=p.owner_id
 where p.owner_id=p_owner_id and p.account_id=p_account_id and p.id=p_approval_id
   and p.venue='binance' and a.venue=p.venue and a.mode='live' and a.status='LIVE_APPROVED'
   and p.credential_fingerprint=a.credential_fingerprint and p.account_updated_at=a.updated_at
   and p.approved_at<=statement_timestamp() and p.expires_at>statement_timestamp() and p.revoked_at is null
   and not exists (select 1 from public.vc_live_order_intents o where o.spot_pilot_approval_id=p.id);
$$;

create or replace function public.vc_live_enroll_binance_spot_automation(p_owner_id uuid,p_ciphertext text,p_fingerprint text,p_product text,p_symbol text,p_max integer,p_daily integer)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.enroll_binance_spot_automation($1,$2,$3,$4,$5,$6,$7);
$$;
create or replace function public.vc_live_stop_binance_spot_automation(p_owner_id uuid,p_account_id uuid)
returns boolean language sql security invoker set search_path='' as $$
 select vc_live_internal.stop_binance_spot_automation($1,$2);
$$;
create or replace function public.vc_live_read_binance_spot_automation(p_owner_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select vc_live_internal.read_binance_spot_automation($1);
$$;
create or replace function public.vc_live_authorize_binance_spot_automation(p_account_id uuid,p_strategy_version text,p_decision_id uuid,p_observed_at timestamptz,p_symbol text,p_side text,p_quantity numeric,p_limit_price numeric)
returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.authorize_binance_spot_automation($1,$2,$3,$4,$5,$6,$7,$8);
$$;
do $$
declare fn text;
begin
 foreach fn in array array[
 'vc_live_internal.enroll_binance_spot_automation(uuid,text,text,text,text,integer,integer)',
 'vc_live_internal.stop_binance_spot_automation(uuid,uuid)',
 'vc_live_internal.read_binance_spot_automation(uuid)',
 'vc_live_internal.authorize_binance_spot_automation(uuid,text,uuid,timestamptz,text,text,numeric,numeric)',
 'public.vc_live_enroll_binance_spot_automation(uuid,text,text,text,text,integer,integer)',
 'public.vc_live_stop_binance_spot_automation(uuid,uuid)',
 'public.vc_live_read_binance_spot_automation(uuid)',
 'public.vc_live_authorize_binance_spot_automation(uuid,text,uuid,timestamptz,text,text,numeric,numeric)']
 loop
  execute 'revoke all on function '||fn||' from public,anon,authenticated,service_role';
  execute 'grant execute on function '||fn||' to service_role';
 end loop;
end;
$$;
commit;
