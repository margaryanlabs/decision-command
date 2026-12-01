-- V202 safe rotation gate, QA-only exact-source TEMP fixture.
-- The PL/pgSQL function below is transformed ONLY by replacing public.
-- with pg_temp. as a test-specific schema identifier. Never production.
-- Github source function blob 8a6986e01ab90df860193ea0ad84ba2b468c9b55
BEGIN;
CREATE TEMP TABLE vc_live_exchange_accounts(
 id uuid primary key,owner_id uuid not null,mode text not null,status text not null,
 credential_fingerprint text,encrypted_credentials text,updated_at timestamptz not null
) ON COMMIT DROP;
CREATE TEMP TABLE vc_live_order_intents(
 owner_id uuid not null,account_id uuid not null,state text not null
) ON COMMIT DROP;
CREATE TEMP TABLE vc_live_exchange_incidents(
 owner_id uuid not null,account_id uuid not null,resolved_at timestamptz
) ON COMMIT DROP;
create or replace function pg_temp.vc_live_rotate_exchange_credentials(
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
 a pg_temp.vc_live_exchange_accounts%rowtype;
begin
 if p_owner_id is null or p_account_id is null or
    p_expected_status is null or p_expected_updated_at is null or
    p_expected_fingerprint is null or p_encrypted_credentials is null or
    p_fingerprint is null or
    p_fingerprint !~ '^[0-9a-f]{64}$' or
    length(p_encrypted_credentials) not between 70 and 4000
 then return 'INVALID_ROTATION_REQUEST'; end if;

 -- Serialize against vc_live_reserve_spot_order and vc_live_claim_spot_dispatch.
 select * into a from pg_temp.vc_live_exchange_accounts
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
  select 1 from pg_temp.vc_live_order_intents o
  where o.owner_id=p_owner_id and o.account_id=p_account_id
    and o.state in ('RESERVED','DISPATCHING','ACKNOWLEDGED',
                    'UNKNOWN','OPEN','PARTIALLY_FILLED')
 ) then return 'KEY_ROTATION_BLOCKED_OPEN_ORDERS'; end if;

 if exists (
  select 1 from pg_temp.vc_live_exchange_incidents i
  where i.owner_id=p_owner_id and i.account_id=p_account_id
    and i.resolved_at is null
 ) then return 'UNRESOLVED_EXCHANGE_INCIDENT'; end if;

 update pg_temp.vc_live_exchange_accounts
  set encrypted_credentials=p_encrypted_credentials,
      credential_fingerprint=p_fingerprint,
      status='TESTNET_ACTIVE',updated_at=clock_timestamp()
  where owner_id=p_owner_id and id=p_account_id;
 if not found then return 'CONNECTION_CHANGED'; end if;
 return 'ROTATED';
end;
$$;
REVOKE ALL ON FUNCTION pg_temp.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)
 FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION pg_temp.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)
 TO service_role;
INSERT INTO pg_temp.vc_live_exchange_accounts(id,owner_id,mode,status,credential_fingerprint,encrypted_credentials,updated_at) VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','testnet','TESTNET_ACTIVE','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-old-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx','2026-11-15T20:00:00Z'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','testnet','PAUSED','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-old-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx','2026-11-15T20:00:00Z'),
 ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','live','LIVE_APPROVED','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-old-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx','2026-11-15T20:00:00Z'),
 ('44444444-4444-4444-8444-444444444444','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','testnet','REVOKED','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',null,'2026-11-15T20:00:00Z');
DO $qa$
DECLARE outcome text; state_value text; remembered text;
BEGIN
outcome:=pg_temp.vc_live_rotate_exchange_credentials('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'ACCOUNT_NOT_FOUND' THEN RAISE EXCEPTION 'QA reject_cross_owner expected ACCOUNT_NOT_FOUND, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'33333333-3333-4333-8333-333333333333'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'MODE_NOT_CERTIFIED' THEN RAISE EXCEPTION 'QA reject_live expected MODE_NOT_CERTIFIED, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','invalid');
 IF outcome<>'INVALID_ROTATION_REQUEST' THEN RAISE EXCEPTION 'QA reject_invalid_fingerprint expected INVALID_ROTATION_REQUEST, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','fake','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'INVALID_ROTATION_REQUEST' THEN RAISE EXCEPTION 'QA reject_short_ciphertext expected INVALID_ROTATION_REQUEST, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'PAUSED','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'CONNECTION_CHANGED' THEN RAISE EXCEPTION 'QA reject_stale_status expected CONNECTION_CHANGED, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-14T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'CONNECTION_CHANGED' THEN RAISE EXCEPTION 'QA reject_stale_timestamp expected CONNECTION_CHANGED, got %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'CONNECTION_CHANGED' THEN RAISE EXCEPTION 'QA reject_stale_fingerprint expected CONNECTION_CHANGED, got %',outcome; END IF;

-- Every nonterminal order must prevent deletion of the old secret.
FOR state_value IN SELECT unnest(ARRAY[
 'RESERVED','DISPATCHING','ACKNOWLEDGED','UNKNOWN','OPEN','PARTIALLY_FILLED'
]::text[]) LOOP
 INSERT INTO pg_temp.vc_live_order_intents(owner_id,account_id,state)
  VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,state_value);
 outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
 IF outcome<>'KEY_ROTATION_BLOCKED_OPEN_ORDERS' THEN
  RAISE EXCEPTION 'QA pending % must block, got %',state_value,outcome;
 END IF;
 DELETE FROM pg_temp.vc_live_order_intents WHERE account_id='11111111-1111-4111-8111-111111111111'::uuid;
END LOOP;
-- Never overwrite old ciphertext on a rejected rotation.
SELECT encrypted_credentials INTO remembered FROM pg_temp.vc_live_exchange_accounts
 WHERE id='11111111-1111-4111-8111-111111111111'::uuid;
IF remembered<>'encrypted-test-only-old-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' THEN RAISE EXCEPTION 'QA rejected rotation erased prior key'; END IF;
INSERT INTO pg_temp.vc_live_exchange_incidents(owner_id,account_id,resolved_at)
 VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,null);
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
IF outcome<>'UNRESOLVED_EXCHANGE_INCIDENT' THEN
 RAISE EXCEPTION 'QA unresolved incident must block rotation: %',outcome; END IF;
DELETE FROM pg_temp.vc_live_exchange_incidents WHERE account_id='11111111-1111-4111-8111-111111111111'::uuid;

IF pg_catalog.has_function_privilege('anon',
 'pg_temp.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'QA anon may execute rotation'; END IF;
IF pg_catalog.has_function_privilege('authenticated',
 'pg_temp.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'QA authenticated may execute rotation'; END IF;
IF NOT pg_catalog.has_function_privilege('service_role',
 'pg_temp.vc_live_rotate_exchange_credentials(uuid,uuid,text,timestamptz,text,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'QA service_role cannot execute rotation'; END IF;

outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
IF outcome<>'ROTATED' THEN RAISE EXCEPTION 'QA valid A rotation failed: %',outcome; END IF;
IF NOT EXISTS (SELECT 1 FROM pg_temp.vc_live_exchange_accounts WHERE id='11111111-1111-4111-8111-111111111111'::uuid
 AND credential_fingerprint='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' AND encrypted_credentials='encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy'
 AND status='TESTNET_ACTIVE') THEN
 RAISE EXCEPTION 'QA valid A rotation did not replace cipher atomically'; END IF;
-- Old version/fingerprint must be rejected after rotation.
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'11111111-1111-4111-8111-111111111111'::uuid,'TESTNET_ACTIVE','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
IF outcome<>'CONNECTION_CHANGED' THEN RAISE EXCEPTION 'QA stale CAS after successful rotate: %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid,'22222222-2222-4222-8222-222222222222'::uuid,'PAUSED','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
IF outcome<>'ROTATED' THEN RAISE EXCEPTION 'QA paused TESTNET reactivation: %',outcome; END IF;
outcome:=pg_temp.vc_live_rotate_exchange_credentials('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'44444444-4444-4444-8444-444444444444'::uuid,'REVOKED','2026-11-15T20:00:00Z'::timestamptz,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','encrypted-test-only-new-yyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyy','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb');
IF outcome<>'ROTATED' THEN RAISE EXCEPTION 'QA revoked testnet re-enrollment: %',outcome; END IF;
END
$qa$;
SELECT 'PASS' AS qa_status,23 AS checked_cases,
 (SELECT count(*) FROM pg_temp.vc_live_exchange_accounts WHERE credential_fingerprint='bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb') AS rotated_synthetic_accounts;
ROLLBACK;
