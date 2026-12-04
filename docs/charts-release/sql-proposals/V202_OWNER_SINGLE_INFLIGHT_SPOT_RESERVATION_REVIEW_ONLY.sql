-- VETO Charts V202 / owner-wide single in-flight spot TESTNET reservation.
-- REVIEW ONLY / NEVER AUTOMATICALLY APPLY.
-- Intended exclusively for LABS2 Charts Supabase zomtqhwbkzvgbaxfzxvs.
-- NOT for institutional Intelligence or the HELIX isolated QA DB.
-- Requires installed V193-V197 schema. The caller is server service_role.
-- This NEW versioned RPC deliberately does not modify the V197 function.
--
-- An account-row lock alone cannot serialize two different exchange accounts.
-- V197 already uses a per-owner advisory transaction lock for all reservations.
-- Preserve it: this function blocks new TESTNET intents while *any* of that
-- owner's TESTNET orders is RESERVED/DISPATCHING/ACKNOWLEDGED/UNKNOWN/
-- OPEN/PARTIALLY_FILLED, regardless of the venue/account.
-- If this function is not deployed, V202 server code fails CLOSED.
begin;

create or replace function public.vc_live_reserve_spot_order_v202(
 p_owner_id uuid,p_account_id uuid,p_client_order_id text,
 p_decision_id uuid,p_symbol text,p_side text,
 p_quantity numeric,p_limit_price numeric,p_notional_usdt numeric
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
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

 select * into a from public.vc_live_exchange_accounts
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

 if exists(select 1 from public.vc_live_order_intents
    where owner_id=p_owner_id and client_order_id=p_client_order_id)
 then return 'DUPLICATE'; end if;

 -- An incident on any owner-connected venue means exposure is not
 -- currently understood. Don't permit a separate second exchange to
 -- place another order until an operator clears the incident.
 if exists(select 1 from public.vc_live_exchange_incidents
    where owner_id=p_owner_id and resolved_at is null)
 then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;

 -- The testnet safety invariant: at most ONE unfinished order per owner.
 -- Terminal partial-fill cancellation is NOT pending, but the remaining
 -- inventory still needs separate risk/position limits before live rollout.
 if exists(select 1 from public.vc_live_order_intents
    where owner_id=p_owner_id and mode='testnet'
      and state in (
       'RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN',
       'OPEN','PARTIALLY_FILLED'
      )
 ) then return 'PENDING_ORDER_RECONCILIATION_REQUIRED'; end if;

 select coalesce(sum(reserved_notional_usdt),0) into spent
 from public.vc_live_order_intents
 where owner_id=p_owner_id and created_at >=
  date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'
  and state<>'REJECTED';
 if spent+p_notional_usdt>100 then return 'DAILY_LIMIT'; end if;

 select count(*) into recent_count from public.vc_live_order_intents
  where owner_id=p_owner_id and
    created_at>clock_timestamp()-interval '20 seconds';
 if recent_count>0 then return 'COOLDOWN'; end if;

 insert into public.vc_live_order_intents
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

-- Defend against PostgreSQL default PUBLIC function EXECUTE.
revoke all on function public.vc_live_reserve_spot_order_v202(
 uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 from public,anon,authenticated;
grant execute on function public.vc_live_reserve_spot_order_v202(
 uuid,uuid,text,uuid,text,text,numeric,numeric,numeric)
 to service_role;
commit;

-- QA ACCEPTANCE BEFORE APPLYING TO LABS2 CHARTS:
-- 1. Verify pg_proc privileges: anon/authenticated/PUBLIC cannot execute.
-- 2. Two distinct authenticated owners: owner B does not block owner A.
-- 3. Two simultaneous V202 reserve RPCs for one owner, on DIFFERENT
--    accounts/venues: exactly one may return RESERVED; the second must
--    return PENDING_ORDER_RECONCILIATION_REQUIRED (or COOLDOWN).
-- 4. UNKNOWN, PARTIALLY_FILLED and DISPATCHING each block; FILLED and
--    PARTIALLY_FILLED_CANCELLED release the in-flight gate, not day budget.
-- 5. Any unresolved incident on a second account stops all new owner orders.
-- 6. LIVE mode and non-approved account never reserve.
-- 7. Inject RPC network ambiguity: server does not fall back to V197,
--    never sends an exchange order, never retries with a fresh client ID.
-- 8. Verify no influence on HELIX worker, Paper ledger or Intelligence DB.
