-- V202 exact-source QA transactional fixture.
-- TEMP objects + ROLLBACK. DO NOT DEPLOY AS A SUPABASE MIGRATION.
-- Source function Git blob: 13f056a820e2637d5b1b3354d1dec4a0a64de1f6
-- Intended environment: separate LABS2 release QA, NOT Charts production.
BEGIN;
CREATE TEMP TABLE vc_live_exchange_accounts (
 id uuid primary key, owner_id uuid not null, venue text not null,
 mode text not null, status text not null
) ON COMMIT DROP;
CREATE TEMP TABLE vc_live_order_intents (
 id bigint generated always as identity primary key,
 owner_id uuid not null,account_id uuid not null,
 venue text not null,mode text not null,client_order_id text not null,
 decision_id uuid not null,symbol text not null,side text not null,
 quantity numeric not null,limit_price numeric not null,
 reserved_notional_usdt numeric not null,
 state text not null default 'RESERVED',
 created_at timestamptz not null default clock_timestamp(),
 unique(owner_id,client_order_id)
) ON COMMIT DROP;
CREATE TEMP TABLE vc_live_exchange_incidents (
 owner_id uuid not null,account_id uuid not null,resolved_at timestamptz
) ON COMMIT DROP;
create or replace function pg_temp.vc_live_reserve_spot_order_v202(
 p_owner_id uuid,p_account_id uuid,p_client_order_id text,
 p_decision_id uuid,p_symbol text,p_side text,
 p_quantity numeric,p_limit_price numeric,p_notional_usdt numeric
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a pg_temp.vc_live_exchange_accounts%rowtype;
 spent numeric;
 recent_count integer;
begin
 if p_owner_id is null or p_account_id is null or p_decision_id is null or
    p_client_order_id is null or p_quantity is null or p_limit_price is null or
    p_notional_usdt is null
 then return 'POLICY_DENIED'; end if;

 -- Keep V197 per-owner linearization BEFORE any state/limit query.
 perform pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('vc_live:'||p_owner_id::text));

 select * into a from pg_temp.vc_live_exchange_accounts
  where id=p_account_id and owner_id=p_owner_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if a.mode<>'testnet' or a.status<>'TESTNET_ACTIVE' then
  return 'ACCOUNT_NOT_APPROVED';
 end if;

 if p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$' or
    p_symbol not in ('BTCUSDT','ETHUSDT','SOLUSDT') or
    p_side not in ('BUY','SELL') or
    p_quantity<=0 or p_limit_price<=0 or
    p_notional_usdt<5 or p_notional_usdt>25 or
    abs(p_quantity*p_limit_price-p_notional_usdt)>0.0000001
 then return 'POLICY_DENIED'; end if;

 if exists(select 1 from pg_temp.vc_live_order_intents
    where owner_id=p_owner_id and client_order_id=p_client_order_id)
 then return 'DUPLICATE'; end if;

 -- An incident on any owner-connected venue means exposure is not
 -- currently understood. Don't permit a separate second exchange to
 -- place another order until an operator clears the incident.
 if exists(select 1 from pg_temp.vc_live_exchange_incidents
    where owner_id=p_owner_id and resolved_at is null)
 then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;

 -- The testnet safety invariant: at most ONE unfinished order per owner.
 -- Terminal partial-fill cancellation is NOT pending, but the remaining
 -- inventory still needs separate risk/position limits before live rollout.
 if exists(select 1 from pg_temp.vc_live_order_intents
    where owner_id=p_owner_id and mode='testnet'
      and state in (
       'RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN',
       'OPEN','PARTIALLY_FILLED'
      )
 ) then return 'PENDING_ORDER_RECONCILIATION_REQUIRED'; end if;

 select coalesce(sum(reserved_notional_usdt),0) into spent
 from pg_temp.vc_live_order_intents
 where owner_id=p_owner_id and created_at >=
  date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'
  and state<>'REJECTED';
 if spent+p_notional_usdt>100 then return 'DAILY_LIMIT'; end if;

 select count(*) into recent_count from pg_temp.vc_live_order_intents
  where owner_id=p_owner_id and
    created_at>clock_timestamp()-interval '20 seconds';
 if recent_count>0 then return 'COOLDOWN'; end if;

 insert into pg_temp.vc_live_order_intents
  (owner_id,account_id,venue,mode,client_order_id,decision_id,
   symbol,side,quantity,limit_price,reserved_notional_usdt)
 values(p_owner_id,p_account_id,a.venue,a.mode,p_client_order_id,
        p_decision_id,p_symbol,p_side,p_quantity,p_limit_price,
        p_notional_usdt)
 on conflict(owner_id,client_order_id) do nothing;
 if not found then return 'DUPLICATE'; end if;
 return 'RESERVED';
end;
$$;
-- Exact versioned function ACL, also rolled back.
REVOKE ALL ON FUNCTION pg_temp.vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION pg_temp.vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 TO service_role;
INSERT INTO pg_temp.vc_live_exchange_accounts(id,owner_id,venue,mode,status) VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','binance','testnet','TESTNET_ACTIVE'),
 ('11111111-1111-4111-8111-111111111112','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bybit','testnet','TESTNET_ACTIVE'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','okx','testnet','TESTNET_ACTIVE'),
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','binance','live','LIVE_APPROVED');
DO $qa$
DECLARE r text; observation_state text;
BEGIN
if pg_catalog.has_function_privilege('anon',
 'pg_temp.vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)','EXECUTE')
 then raise exception 'QA ANON may execute restricted function'; end if;
if pg_catalog.has_function_privilege('authenticated',
 'pg_temp.vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)','EXECUTE')
 then raise exception 'QA authenticated may execute restricted function'; end if;
if not pg_catalog.has_function_privilege('service_role',
 'pg_temp.vc_live_reserve_spot_order_v202(uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)','EXECUTE')
 then raise exception 'QA service_role lacks function EXECUTE'; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'veto_ownerA000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'RESERVED' then raise exception 'QA owner_a_initial: expected RESERVED, got %',r; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'veto_ownerA000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'DUPLICATE' then raise exception 'QA duplicate_id: expected DUPLICATE, got %',r; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111112'::uuid,'veto_ownerA000002','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'PENDING_ORDER_RECONCILIATION_REQUIRED' then raise exception 'QA pending_cross_venue: expected PENDING_ORDER_RECONCILIATION_REQUIRED, got %',r; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'22222222-2222-4222-8222-222222222222'::uuid,'veto_ownerB000001','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'RESERVED' then raise exception 'QA independent_owner: expected RESERVED, got %',r; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'veto_ownerB000002','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'ACCOUNT_MISSING' then raise exception 'QA cross_owner_account: expected ACCOUNT_MISSING, got %',r; end if;
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'33333333-3333-4333-8333-333333333333'::uuid,'veto_ownerA000003','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'ACCOUNT_NOT_APPROVED' then raise exception 'QA live_rejected: expected ACCOUNT_NOT_APPROVED, got %',r; end if;
-- Every possible unfinished state blocks even a DIFFERENT exchange account.
FOR observation_state IN
 SELECT unnest(ARRAY['RESERVED','DISPATCHING','ACKNOWLEDGED',
                     'UNKNOWN','OPEN','PARTIALLY_FILLED']::text[])
LOOP
 update pg_temp.vc_live_order_intents set state=observation_state
  where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid
   and client_order_id='veto_ownerA000001';
 r:=pg_temp.vc_live_reserve_spot_order_v202(
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
  '11111111-1111-4111-8111-111111111112'::uuid,
  'veto_ownerA000020',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
  'ETHUSDT','BUY',0.01,2000,20);
 if r<>'PENDING_ORDER_RECONCILIATION_REQUIRED' then
  raise exception 'QA pending state % did not block: %',observation_state,r;
 end if;
END LOOP;
update pg_temp.vc_live_order_intents set state='UNKNOWN'
 where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid and client_order_id='veto_ownerA000001';
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111112'::uuid,'veto_ownerA000004','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'PENDING_ORDER_RECONCILIATION_REQUIRED'
 then raise exception 'QA unknown order must block new testnet request: %',r; end if;
update pg_temp.vc_live_order_intents set state='FILLED'
 where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid and client_order_id='veto_ownerA000001';
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111112'::uuid,'veto_ownerA000005','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'COOLDOWN'
 then raise exception 'QA terminal order should defer to 20s cooldown: %',r; end if;
insert into pg_temp.vc_live_exchange_incidents(owner_id,account_id,resolved_at)
 values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,null);
r:=pg_temp.vc_live_reserve_spot_order_v202('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111112'::uuid,'veto_ownerA000006','dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,'BTCUSDT','BUY',0.001,20000,20);
if r<>'UNRESOLVED_EXCHANGE_INCIDENT'
 then raise exception 'QA second-account incident must block owner: %',r; end if;

-- Once the incident is independently resolved and the terminal order
-- is older than cooldown, a fresh TESTNET intent may reserve.
update pg_temp.vc_live_exchange_incidents set resolved_at=clock_timestamp()
 where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
update pg_temp.vc_live_order_intents
 set created_at=clock_timestamp()-interval '30 seconds'
 where owner_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid;
r:=pg_temp.vc_live_reserve_spot_order_v202(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 '11111111-1111-4111-8111-111111111112'::uuid,
 'veto_ownerA000007',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.001,20000,20);
if r<>'RESERVED' then
 raise exception 'QA resolved terminal then fresh reserve expected RESERVED: %',r;
end if;

-- PAUSED accounts reject even when the owner has no unresolved incidents.
update pg_temp.vc_live_exchange_accounts set status='PAUSED'
 where id='11111111-1111-4111-8111-111111111112'::uuid;
r:=pg_temp.vc_live_reserve_spot_order_v202(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 '11111111-1111-4111-8111-111111111112'::uuid,
 'veto_ownerA000008',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.001,20000,20);
if r<>'ACCOUNT_NOT_APPROVED' then
 raise exception 'QA PAUSED account must refuse reserve: %',r;
end if;
update pg_temp.vc_live_exchange_accounts set status='TESTNET_ACTIVE'
 where id='11111111-1111-4111-8111-111111111112'::uuid;

-- Input guards are evaluated before any reservation/day-budget logic.
r:=pg_temp.vc_live_reserve_spot_order_v202(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 '11111111-1111-4111-8111-111111111112'::uuid,
 'veto_ownerA000009',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.001,20000,9999);
if r<>'POLICY_DENIED' then
 raise exception 'QA invalid notional must refuse: %',r;
end if;
r:=pg_temp.vc_live_reserve_spot_order_v202(
 null,
 '11111111-1111-4111-8111-111111111112'::uuid,
 'veto_ownerA000010',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.001,20000,20);
if r<>'POLICY_DENIED' then
 raise exception 'QA missing owner must refuse: %',r;
end if;

-- A partial-fill cancellation is terminal but still consumes daily
-- notional. Add one synthetic previously-settled 60-USDT order and
-- verify no more capacity exists: 20 + 20 + 60 = 100.
update pg_temp.vc_live_order_intents
 set state='PARTIALLY_FILLED_CANCELLED',
     created_at=clock_timestamp()-interval '30 seconds'
 where client_order_id='veto_ownerA000007';
insert into pg_temp.vc_live_order_intents
 (owner_id,account_id,venue,mode,client_order_id,decision_id,
  symbol,side,quantity,limit_price,reserved_notional_usdt,
  state,created_at)
 values(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 '11111111-1111-4111-8111-111111111111'::uuid,
 'binance','testnet','veto_ownerA000011',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.003,20000,60,'FILLED',
 clock_timestamp()-interval '30 seconds');
r:=pg_temp.vc_live_reserve_spot_order_v202(
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 '11111111-1111-4111-8111-111111111112'::uuid,
 'veto_ownerA000012',
 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid,
 'BTCUSDT','BUY',0.00025,20000,5);
if r<>'DAILY_LIMIT' then
 raise exception 'QA terminal partial fill must still consume daily cap: %',r;
end if;
END
$qa$;
SELECT 'PASS' AS qa_status,23 AS checked_cases,
 (SELECT COUNT(*) FROM pg_temp.vc_live_order_intents) AS synthetic_reserved_rows;
ROLLBACK;
