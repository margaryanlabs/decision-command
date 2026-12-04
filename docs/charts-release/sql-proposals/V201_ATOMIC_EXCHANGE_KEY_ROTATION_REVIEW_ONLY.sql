-- VETO Charts V202 security patch: eliminate the exchange-credential rotation TOCTOU.
-- REVIEW ONLY / NOT APPLIED. Intended ONLY for LABS2 Charts project
-- zomtqhwbkzvgbaxfzxvs. Never run against institutional Intelligence.
-- A previous pending-order check before HTTP key verification can race with
-- a new reservation. This function rechecks under the SAME row lock used by
-- reservation, dispatch, pause, incident handling, and key revocation.
-- No real-money trade, schema table or secret is changed by this file.
begin;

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
 if a.status<>p_expected_status or
    a.updated_at<>p_expected_updated_at or
    a.credential_fingerprint<>p_expected_fingerprint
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

-- ACCEPTANCE BEFORE ANY APPLICATION:
-- 1. Read pg_catalog.pg_proc.proacl for this signature; anon/auth denied.
-- 2. Two-owner A/B tests; cross-owner account id must yield ACCOUNT_NOT_FOUND.
-- 3. In a transactional QA fixture, lock account A, concurrently reserve and
--    attempt rotation; one wins, and rotation must NEVER erase an in-flight key.
-- 4. Test one unresolved incident, one RESERVED order, one DISPATCHING order.
-- 5. Test stale expected fingerprint/time/status and safe REVOKED re-enrollment.
-- 6. No migration to LIVE or institutional project; real trades remain OFF.
