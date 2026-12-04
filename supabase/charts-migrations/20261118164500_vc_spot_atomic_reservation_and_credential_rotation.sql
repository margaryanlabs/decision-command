-- VETO Charts only. Requires the installed Exchange Command ledger and roles.
-- Pair with the decimal-string writer in veto-charts-live-execution.server.ts.
-- Both functions intentionally refuse MAINNET accounts. Production application
-- is a separate release gate. This file does not change existing order RPCs.
begin;

do $prerequisites$
begin
 if to_regclass('public.vc_live_exchange_accounts') is null or
    to_regclass('public.vc_live_order_intents') is null or
    to_regclass('public.vc_live_exchange_incidents') is null or
    to_regprocedure('public.vc_live_claim_spot_dispatch(uuid,uuid,text,text)') is null then
  raise exception 'Charts Exchange Command baseline is missing';
 end if;
end;
$prerequisites$;

create or replace function public.vc_live_reserve_spot_order_v202(
 p_owner_id uuid,p_account_id uuid,p_client_order_id text,
 p_decision_id uuid,p_symbol text,p_side text,
 p_quantity numeric,p_limit_price numeric,p_notional_usdt numeric
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 exact_notional numeric;
 reserved_notional numeric;
 spent numeric;
 recent_count integer;
begin
 if p_owner_id is null or p_account_id is null or p_decision_id is null or
    p_client_order_id is null or p_symbol is null or p_side is null or
    p_quantity is null or p_limit_price is null or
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
    p_quantity not between 0.00000001 and 999999999999.99999999 or
    p_limit_price not between 0.00000001 and 999999999999.99999999 or
    p_quantity<>trunc(p_quantity,8) or p_limit_price<>trunc(p_limit_price,8)
 then return 'POLICY_DENIED'; end if;

 exact_notional:=p_quantity*p_limit_price;
 if exact_notional not between 5 and 25 or exact_notional<>p_notional_usdt
 then return 'POLICY_DENIED'; end if;

 -- Reserve no less than the exact amount at the ledger's 8-decimal scale.
 reserved_notional:=ceil(exact_notional*100000000)/100000000;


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
 where owner_id=p_owner_id and mode='testnet' and created_at >=
  date_trunc('day',clock_timestamp() at time zone 'UTC') at time zone 'UTC'
  and state<>'REJECTED';
 if spent+reserved_notional>100 then return 'DAILY_LIMIT'; end if;

 select count(*) into recent_count from public.vc_live_order_intents
  where owner_id=p_owner_id and mode='testnet' and
    created_at>clock_timestamp()-interval '20 seconds';
 if recent_count>0 then return 'COOLDOWN'; end if;

 insert into public.vc_live_order_intents
  (owner_id,account_id,venue,mode,client_order_id,decision_id,
   symbol,side,quantity,limit_price,reserved_notional_usdt)
 values(p_owner_id,p_account_id,a.venue,a.mode,p_client_order_id,
        p_decision_id,p_symbol,p_side,p_quantity,p_limit_price,
        reserved_notional)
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

create or replace function public.vc_live_rotate_exchange_credentials(
 p_owner_id uuid,
 p_account_id uuid,
 p_expected_status text,
 p_expected_updated_at timestamptz,
 p_expected_fingerprint text,
 p_encrypted_credentials text,
 p_fingerprint text
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
begin
 if p_owner_id is null or p_account_id is null or
    p_expected_status is null or p_expected_updated_at is null or
    p_expected_fingerprint is null or p_encrypted_credentials is null or
    p_fingerprint is null or
    p_fingerprint !~ '^[0-9a-f]{64}$' or
    length(p_encrypted_credentials) not between 70 and 4000
 then return 'INVALID_ROTATION_REQUEST'; end if;

 -- Serialize against vc_live_reserve_spot_order and vc_live_claim_spot_dispatch.
 select * into a from public.vc_live_exchange_accounts
  where owner_id=p_owner_id and id=p_account_id for update;
 if not found then return 'ACCOUNT_NOT_FOUND'; end if;
 -- Browser enrollment currently accepts TESTNET only, never live credentials.
 if a.mode<>'testnet' then return 'MODE_NOT_CERTIFIED'; end if;
 if a.status not in ('TESTNET_ACTIVE','PAUSED','REVOKED') then
  return 'CONNECTION_CHANGED';
 end if;
 if a.status is distinct from p_expected_status or
    a.updated_at is distinct from p_expected_updated_at or
    a.credential_fingerprint is distinct from p_expected_fingerprint
 then return 'CONNECTION_CHANGED'; end if;

 -- MUST execute after obtaining the row lock. Merely checking this before
 -- calling the remote venue key verifier is NOT safe.
 if exists (
  select 1 from public.vc_live_order_intents o
  where o.owner_id=p_owner_id and o.account_id=p_account_id
    and o.state in ('RESERVED','DISPATCHING','ACKNOWLEDGED',
                    'UNKNOWN','OPEN','PARTIALLY_FILLED')
 ) then return 'KEY_ROTATION_BLOCKED_OPEN_ORDERS'; end if;

 if exists (
  select 1 from public.vc_live_exchange_incidents i
  where i.owner_id=p_owner_id and i.account_id=p_account_id
    and i.resolved_at is null
 ) then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;

 update public.vc_live_exchange_accounts
  set encrypted_credentials=p_encrypted_credentials,
      credential_fingerprint=p_fingerprint,
      status='TESTNET_ACTIVE',updated_at=clock_timestamp()
  where owner_id=p_owner_id and id=p_account_id;
 if not found then return 'CONNECTION_CHANGED'; end if;
 return 'ROTATED';
end;
$$;

-- Revoke PUBLIC execution. Only the server-held Charts service role may
-- call this invoker function. The API must fail closed if it is missing.
revoke all on function public.vc_live_rotate_exchange_credentials(
 uuid,uuid,text,timestamptz,text,text,text)
 from public,anon,authenticated;
grant execute on function public.vc_live_rotate_exchange_credentials(
 uuid,uuid,text,timestamptz,text,text,text)
 to service_role;

commit;
