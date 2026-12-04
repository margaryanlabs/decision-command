-- VETO Charts Exchange schema V192/V193. SOURCE SNAPSHOT.
-- APPLIED 2026-11-15 via Supabase migration veto_charts_v193_exchange_vault_and_spot_ledger.
-- Target ONLY consumer LABS2 (zomtqhwbkzvgbaxfzxvs), NEVER institutional VETO.
-- This is not an institutional repo migration; do not apply automatically again.
-- Service-only; encrypted keys must never enter client, JWT, response or logs.
-- Post-migration RLS and grants verified; browser/venue integration tests remain pending.

create table if not exists public.vc_live_exchange_accounts (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 venue text not null check(venue in ('binance','bybit','okx')),
 mode text not null check(mode in ('testnet','live')),
 status text not null default 'LIVE_PENDING'
  check(status in ('TESTNET_ACTIVE','LIVE_PENDING','LIVE_APPROVED','PAUSED','REVOKED')),
 encrypted_credentials text check(
  (status='REVOKED' and encrypted_credentials is null) or
  (status<>'REVOKED' and encrypted_credentials is not null and
   length(encrypted_credentials) between 70 and 4000)),
 credential_fingerprint text not null check(length(credential_fingerprint)=64),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 unique(owner_id,venue,mode),
 unique(id,owner_id),
 constraint vc_live_account_state_check check(
  (mode='testnet' and status in ('TESTNET_ACTIVE','PAUSED','REVOKED')) or
  (mode='live' and status in ('LIVE_PENDING','LIVE_APPROVED','PAUSED','REVOKED'))
 )
);
create table if not exists public.vc_live_order_intents (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 account_id uuid not null,
 venue text not null check(venue in ('binance','bybit','okx')),
 mode text not null check(mode in ('testnet','live')),
 symbol text not null check(symbol in ('BTCUSDT','ETHUSDT','SOLUSDT')),
 side text not null check(side in ('BUY','SELL')),
 client_order_id text not null check(client_order_id ~ '^veto_[A-Za-z0-9_-]{8,24}$'),
 decision_id uuid not null,
 quantity numeric(26,8) not null check(quantity>0),
 limit_price numeric(26,8) not null check(limit_price>0),
 reserved_notional_usdt numeric(24,8) not null
  check(reserved_notional_usdt>=5 and reserved_notional_usdt<=25),
 state text not null default 'RESERVED'
  check(state in ('RESERVED','ACKNOWLEDGED','REJECTED','UNKNOWN','OPEN','PARTIALLY_FILLED',
                 'FILLED','CANCELLED')),
 exchange_order_id text,
 executed_quantity numeric(26,8) check(executed_quantity>=0),
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 foreign key(account_id,owner_id) references public.vc_live_exchange_accounts(id,owner_id),
 unique(owner_id,client_order_id),
 unique(account_id,client_order_id)
);
create index if not exists vc_live_order_owner_recent
 on public.vc_live_order_intents(owner_id,created_at desc);
create index if not exists vc_live_order_unknown
 on public.vc_live_order_intents(owner_id,state,created_at desc)
 where state in ('RESERVED','ACKNOWLEDGED','UNKNOWN','OPEN','PARTIALLY_FILLED');

alter table public.vc_live_exchange_accounts enable row level security;
alter table public.vc_live_order_intents enable row level security;
revoke all on public.vc_live_exchange_accounts, public.vc_live_order_intents
 from public, anon, authenticated;
grant select,insert,update on public.vc_live_exchange_accounts
 to service_role;
grant select,insert,update on public.vc_live_order_intents
 to service_role;

-- An atomic, single-transaction gate. No live route can bypass this safely.
-- Service role only, SECURITY INVOKER, owner advisory lock, unique order-id.
create or replace function public.vc_live_reserve_spot_order(
 p_owner_id uuid, p_account_id uuid, p_client_order_id text,
 p_decision_id uuid, p_symbol text, p_side text,
 p_quantity numeric, p_limit_price numeric, p_notional_usdt numeric
) returns text language plpgsql security invoker set search_path='' as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 spent numeric;
 recent_count integer;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||p_owner_id::text));
 select * into a from public.vc_live_exchange_accounts
  where id=p_account_id and owner_id=p_owner_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if a.status not in ('TESTNET_ACTIVE','LIVE_APPROVED') then return 'ACCOUNT_NOT_APPROVED'; end if;
 if p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$'
  or p_decision_id is null or p_symbol not in ('BTCUSDT','ETHUSDT','SOLUSDT')
  or p_side not in ('BUY','SELL') or p_quantity<=0 or p_limit_price<=0
  or p_notional_usdt<5 or p_notional_usdt>25
  or abs(p_quantity*p_limit_price-p_notional_usdt)>0.0000001
 then return 'POLICY_DENIED'; end if;
 if exists(select 1 from public.vc_live_order_intents
    where owner_id=p_owner_id and client_order_id=p_client_order_id)
 then return 'DUPLICATE'; end if;
 select coalesce(sum(reserved_notional_usdt),0) into spent
 from public.vc_live_order_intents
 where owner_id=p_owner_id and created_at >=
   date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'
   and state <> 'REJECTED';
 if spent+p_notional_usdt>100 then return 'DAILY_LIMIT'; end if;
 select count(*) into recent_count from public.vc_live_order_intents
  where owner_id=p_owner_id and created_at > clock_timestamp()-interval '20 seconds';
 if recent_count>0 then return 'COOLDOWN'; end if;
 insert into public.vc_live_order_intents
  (owner_id,account_id,venue,mode,client_order_id,decision_id,symbol,
   side,quantity,limit_price,reserved_notional_usdt)
 values(p_owner_id,p_account_id,a.venue,a.mode,p_client_order_id,p_decision_id,
        p_symbol,p_side,p_quantity,p_limit_price,p_notional_usdt)
 on conflict (owner_id,client_order_id) do nothing;
 if not found then return 'DUPLICATE'; end if;
 return 'RESERVED';
end;
$$;
revoke all on function public.vc_live_reserve_spot_order(
 uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.vc_live_reserve_spot_order(
 uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 to service_role;
-- OPERATIONAL GATES before use: verify no inherited grants / exposed views,
-- two real user A/B tests, data API schema exposure and Supabase advisors.


-- V193 / owner-scoped persistent attempt throttling. Single row per owner/action.
-- If unavailable, server must fail closed for risky actions rather than bypass limits.
create table if not exists public.vc_live_request_limits (
 owner_id uuid not null references auth.users(id) on delete cascade,
 action text not null check(action in ('connect','quote','balance','preview','submit','reconcile')),
 window_start timestamptz not null default clock_timestamp(),
 attempts integer not null default 0 check(attempts between 0 and 10000),
 primary key(owner_id,action)
);
alter table public.vc_live_request_limits enable row level security;
revoke all on public.vc_live_request_limits from public,anon,authenticated;
grant select,insert,update on public.vc_live_request_limits to service_role;

create or replace function public.vc_live_rate_limit(p_owner_id uuid,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare
 window_length interval;
 max_attempts integer;
 current_record public.vc_live_request_limits%rowtype;
begin
 if p_owner_id is null then return false; end if;
 case p_action
  when 'connect' then window_length:=interval '1 hour'; max_attempts:=5;
  when 'quote' then window_length:=interval '1 minute'; max_attempts:=15;
  when 'balance' then window_length:=interval '1 minute'; max_attempts:=10;
  when 'preview' then window_length:=interval '1 minute'; max_attempts:=10;
  when 'submit' then window_length:=interval '1 minute'; max_attempts:=6;
  when 'reconcile' then window_length:=interval '1 minute'; max_attempts:=15;
  else return false;
 end case;
 perform pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('vc_live_rate:'||p_owner_id::text||':'||p_action));
 select * into current_record
  from public.vc_live_request_limits
  where owner_id=p_owner_id and action=p_action for update;
 if not found then
  insert into public.vc_live_request_limits(owner_id,action,attempts)
   values(p_owner_id,p_action,1);
  return true;
 end if;
 if current_record.window_start+window_length<=clock_timestamp() then
  update public.vc_live_request_limits set attempts=1,window_start=clock_timestamp()
  where owner_id=p_owner_id and action=p_action;
  return true;
 end if;
 if current_record.attempts>=max_attempts then return false; end if;
 update public.vc_live_request_limits set attempts=attempts+1
  where owner_id=p_owner_id and action=p_action;
 return true;
end;
$$;
revoke all on function public.vc_live_rate_limit(uuid,text)
 from public,anon,authenticated;
grant execute on function public.vc_live_rate_limit(uuid,text) to service_role;
