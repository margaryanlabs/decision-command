-- Production read-only CEX credential vault.
-- Raw API material is encrypted by supabase_vault and never exposed to PostgREST roles.
create table if not exists veto.exchange_vault_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  venue text not null check (venue in ('binance', 'bybit')),
  credential_ref uuid not null unique default gen_random_uuid(),
  vault_secret_id uuid not null unique,
  api_key_fingerprint text not null,
  provider_account_id text,
  account_label text not null,
  status text not null default 'VERIFIED' check (status in ('VERIFIED', 'DEGRADED', 'REVOKED')),
  last_verified_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  unique (user_id, venue)
);

create table if not exists veto.exchange_vault_audit (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  credential_ref uuid,
  venue text not null,
  event text not null check (event in ('CONNECTED', 'VERIFIED', 'ROTATED', 'DEGRADED', 'REVOKED', 'DISCONNECTED')),
  result text not null check (result in ('SUCCESS', 'REJECTED', 'FAILED')),
  reason_code text,
  provider_account_id text,
  occurred_at timestamptz not null default now()
);

create table if not exists veto.exchange_vault_idempotency (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation text not null check (operation in ('CONNECT', 'ROTATE', 'REVOKE', 'DISCONNECT')),
  idempotency_key text not null check (char_length(idempotency_key) between 16 and 160),
  request_hash text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, operation, idempotency_key)
);

alter table public.veto_connections
  add column if not exists account_label text;

alter table veto.exchange_vault_credentials enable row level security;
alter table veto.exchange_vault_audit enable row level security;
alter table veto.exchange_vault_idempotency enable row level security;

-- No browser role gets table or function access. The authenticated Edge Function uses service_role.
revoke all on table veto.exchange_vault_credentials, veto.exchange_vault_audit, veto.exchange_vault_idempotency from anon, authenticated, public;
revoke insert, update, delete on table public.veto_connections from authenticated;
grant select on table public.veto_connections to authenticated;

create or replace function veto.require_vault_service()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role' then
    raise exception 'vault service authorization required' using errcode = '42501';
  end if;
end;
$$;

create or replace function veto.vault_store_credential(
  p_user_id uuid,
  p_venue text,
  p_api_key text,
  p_api_secret text,
  p_account_label text,
  p_provider_account_id text,
  p_operation text,
  p_idempotency_key text,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing jsonb;
  v_existing_hash text;
  v_secret_id uuid;
  v_ref uuid;
  v_event text;
  v_response jsonb;
begin
  perform veto.require_vault_service();

  if p_user_id is null or p_venue not in ('binance', 'bybit')
    or nullif(btrim(p_api_key), '') is null or nullif(btrim(p_api_secret), '') is null
    or p_operation not in ('CONNECT', 'ROTATE')
    or nullif(btrim(p_idempotency_key), '') is null or nullif(btrim(p_request_hash), '') is null then
    raise exception 'invalid vault request' using errcode = '22023';
  end if;

  select response, request_hash into v_existing, v_existing_hash
  from veto.exchange_vault_idempotency
  where user_id = p_user_id and operation = p_operation and idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_existing_hash <> p_request_hash then
      raise exception 'idempotency key reuse rejected' using errcode = '22023';
    end if;
    return v_existing;
  end if;

  if p_operation = 'CONNECT' then
    if exists (
      select 1 from veto.exchange_vault_credentials
      where user_id = p_user_id and venue = p_venue and status <> 'REVOKED'
    ) then
      raise exception 'active credential already exists; rotate it instead' using errcode = '23505';
    end if;

    v_secret_id := vault.create_secret(
      jsonb_build_object('api_key', p_api_key, 'api_secret', p_api_secret)::text,
      'veto-exchange-' || p_venue || '-' || gen_random_uuid()::text,
      'VETO read-only exchange credential'
    );

    insert into veto.exchange_vault_credentials (
      user_id, venue, vault_secret_id, api_key_fingerprint, provider_account_id,
      account_label, status, last_verified_at, last_error_code
    ) values (
      p_user_id, p_venue, v_secret_id,
      encode(extensions.digest(p_api_key, 'sha256'), 'hex'),
      nullif(btrim(p_provider_account_id), ''),
      left(coalesce(nullif(btrim(p_account_label), ''), initcap(p_venue) || ' read-only'), 120),
      'VERIFIED', now(), null
    ) returning credential_ref into v_ref;

    v_event := 'CONNECTED';
  else
    select credential_ref, vault_secret_id into v_ref, v_secret_id
    from veto.exchange_vault_credentials
    where user_id = p_user_id and venue = p_venue and status <> 'REVOKED'
    for update;

    if not found then
      raise exception 'no active credential to rotate' using errcode = 'P0002';
    end if;

    perform vault.update_secret(
      v_secret_id,
      jsonb_build_object('api_key', p_api_key, 'api_secret', p_api_secret)::text,
      null,
      'VETO read-only exchange credential'
    );

    update veto.exchange_vault_credentials
    set api_key_fingerprint = encode(extensions.digest(p_api_key, 'sha256'), 'hex'),
        provider_account_id = nullif(btrim(p_provider_account_id), ''),
        account_label = left(coalesce(nullif(btrim(p_account_label), ''), account_label), 120),
        status = 'VERIFIED',
        last_verified_at = now(),
        last_error_code = null,
        updated_at = now()
    where credential_ref = v_ref;

    v_event := 'ROTATED';
  end if;

  insert into public.veto_connections (
    user_id, venue, connection_mode, credential_ref, status, account_label, last_verified_at
  ) values (
    p_user_id, p_venue, 'READ_ONLY', v_ref::text, 'VERIFIED',
    left(coalesce(nullif(btrim(p_account_label), ''), initcap(p_venue) || ' read-only'), 120), now()
  )
  on conflict (user_id, venue) do update
    set connection_mode = 'READ_ONLY',
        credential_ref = excluded.credential_ref,
        status = 'VERIFIED',
        account_label = excluded.account_label,
        last_verified_at = excluded.last_verified_at,
        updated_at = now();

  insert into veto.exchange_vault_audit (
    user_id, credential_ref, venue, event, result, provider_account_id
  ) values (p_user_id, v_ref, p_venue, v_event, 'SUCCESS', nullif(btrim(p_provider_account_id), ''));

  v_response := jsonb_build_object(
    'credentialRef', v_ref::text,
    'venue', p_venue,
    'status', 'VERIFIED',
    'accountLabel', left(coalesce(nullif(btrim(p_account_label), ''), initcap(p_venue) || ' read-only'), 120),
    'lastVerifiedAt', now()
  );

  insert into veto.exchange_vault_idempotency (
    user_id, operation, idempotency_key, request_hash, response
  ) values (p_user_id, p_operation, p_idempotency_key, p_request_hash, v_response);

  return v_response;
end;
$$;

create or replace function veto.vault_load_credential(
  p_user_id uuid,
  p_venue text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_id uuid;
  v_ref uuid;
  v_payload jsonb;
begin
  perform veto.require_vault_service();

  select credential_ref, vault_secret_id into v_ref, v_secret_id
  from veto.exchange_vault_credentials
  where user_id = p_user_id and venue = p_venue and status <> 'REVOKED';

  if not found then
    raise exception 'no active credential' using errcode = 'P0002';
  end if;

  select decrypted_secret::jsonb into v_payload
  from vault.decrypted_secrets
  where id = v_secret_id;

  if v_payload is null or nullif(v_payload->>'api_key', '') is null or nullif(v_payload->>'api_secret', '') is null then
    raise exception 'vault secret unavailable' using errcode = 'P0001';
  end if;

  return jsonb_build_object(
    'credential_ref', v_ref::text,
    'venue', p_venue,
    'api_key', v_payload->>'api_key',
    'api_secret', v_payload->>'api_secret'
  );
end;
$$;

create or replace function veto.vault_record_verification(
  p_user_id uuid,
  p_venue text,
  p_verified boolean,
  p_account_label text default null,
  p_provider_account_id text default null,
  p_reason_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref uuid;
  v_status text := case when p_verified then 'VERIFIED' else 'DEGRADED' end;
begin
  perform veto.require_vault_service();

  select credential_ref into v_ref
  from veto.exchange_vault_credentials
  where user_id = p_user_id and venue = p_venue and status <> 'REVOKED'
  for update;

  if not found then
    raise exception 'no active credential' using errcode = 'P0002';
  end if;

  update veto.exchange_vault_credentials
  set status = v_status,
      account_label = coalesce(nullif(btrim(p_account_label), ''), account_label),
      provider_account_id = coalesce(nullif(btrim(p_provider_account_id), ''), provider_account_id),
      last_verified_at = case when p_verified then now() else last_verified_at end,
      last_error_code = case when p_verified then null else left(coalesce(p_reason_code, 'VERIFICATION_FAILED'), 80) end,
      updated_at = now()
  where credential_ref = v_ref;

  update public.veto_connections
  set status = v_status,
      account_label = coalesce(nullif(btrim(p_account_label), ''), account_label),
      last_verified_at = case when p_verified then now() else last_verified_at end,
      updated_at = now()
  where user_id = p_user_id and venue = p_venue;

  insert into veto.exchange_vault_audit (
    user_id, credential_ref, venue, event, result, reason_code, provider_account_id
  ) values (
    p_user_id, v_ref, p_venue,
    case when p_verified then 'VERIFIED' else 'DEGRADED' end,
    case when p_verified then 'SUCCESS' else 'FAILED' end,
    case when p_verified then null else left(coalesce(p_reason_code, 'VERIFICATION_FAILED'), 80) end,
    nullif(btrim(p_provider_account_id), '')
  );

  return jsonb_build_object('credentialRef', v_ref::text, 'venue', p_venue, 'status', v_status);
end;
$$;

create or replace function veto.vault_revoke_credential(
  p_user_id uuid,
  p_venue text,
  p_operation text,
  p_idempotency_key text,
  p_request_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing jsonb;
  v_existing_hash text;
  v_ref uuid;
  v_secret_id uuid;
  v_response jsonb;
begin
  perform veto.require_vault_service();

  if p_operation not in ('REVOKE', 'DISCONNECT')
    or nullif(btrim(p_idempotency_key), '') is null or nullif(btrim(p_request_hash), '') is null then
    raise exception 'invalid vault request' using errcode = '22023';
  end if;

  select response, request_hash into v_existing, v_existing_hash
  from veto.exchange_vault_idempotency
  where user_id = p_user_id and operation = p_operation and idempotency_key = p_idempotency_key
  for update;

  if found then
    if v_existing_hash <> p_request_hash then
      raise exception 'idempotency key reuse rejected' using errcode = '22023';
    end if;
    return v_existing;
  end if;

  select credential_ref, vault_secret_id into v_ref, v_secret_id
  from veto.exchange_vault_credentials
  where user_id = p_user_id and venue = p_venue and status <> 'REVOKED'
  for update;

  if found then
    delete from vault.secrets where id = v_secret_id;

    update veto.exchange_vault_credentials
    set status = 'REVOKED', revoked_at = now(), updated_at = now(),
        last_error_code = null
    where credential_ref = v_ref;

    update public.veto_connections
    set status = 'DISCONNECTED', credential_ref = null, updated_at = now()
    where user_id = p_user_id and venue = p_venue;

    insert into veto.exchange_vault_audit (
      user_id, credential_ref, venue, event, result
    ) values (
      p_user_id, v_ref, p_venue,
      case when p_operation = 'DISCONNECT' then 'DISCONNECTED' else 'REVOKED' end,
      'SUCCESS'
    );
  end if;

  v_response := jsonb_build_object('venue', p_venue, 'status', 'DISCONNECTED');
  insert into veto.exchange_vault_idempotency (
    user_id, operation, idempotency_key, request_hash, response
  ) values (p_user_id, p_operation, p_idempotency_key, p_request_hash, v_response);

  return v_response;
end;
$$;

create or replace function veto.vault_list_connections(p_user_id uuid)
returns table (
  credential_ref uuid,
  venue text,
  status text,
  account_label text,
  last_verified_at timestamptz,
  last_error_code text
)
language sql
security definer
set search_path = ''
as $$
  select credential_ref, venue, status, account_label, last_verified_at, last_error_code
  from veto.exchange_vault_credentials
  where user_id = p_user_id and status <> 'REVOKED'
  order by venue;
$$;

revoke all on function veto.require_vault_service() from public, anon, authenticated;
revoke all on function veto.vault_store_credential(uuid, text, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function veto.vault_load_credential(uuid, text) from public, anon, authenticated;
revoke all on function veto.vault_record_verification(uuid, text, boolean, text, text, text) from public, anon, authenticated;
revoke all on function veto.vault_revoke_credential(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function veto.vault_list_connections(uuid) from public, anon, authenticated;

grant execute on function veto.vault_store_credential(uuid, text, text, text, text, text, text, text, text) to service_role;
grant execute on function veto.vault_load_credential(uuid, text) to service_role;
grant execute on function veto.vault_record_verification(uuid, text, boolean, text, text, text) to service_role;
grant execute on function veto.vault_revoke_credential(uuid, text, text, text, text) to service_role;
grant execute on function veto.vault_list_connections(uuid) to service_role;
