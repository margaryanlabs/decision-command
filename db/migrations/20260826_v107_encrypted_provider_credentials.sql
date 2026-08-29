begin;

create schema if not exists private;

create table if not exists private.veto_provider_credentials (
  credential_reference text not null,
  credential_version text not null,
  ciphertext bytea not null,
  nonce bytea not null,
  key_version text not null,
  created_at timestamptz not null default now(),
  rotated_at timestamptz,
  revoked_at timestamptz,
  primary key (credential_reference, credential_version),
  constraint veto_provider_credentials_reference_check check (length(credential_reference) between 1 and 120),
  constraint veto_provider_credentials_version_check check (length(credential_version) between 1 and 80),
  constraint veto_provider_credentials_ciphertext_check check (octet_length(ciphertext) > 16),
  constraint veto_provider_credentials_nonce_check check (octet_length(nonce) = 12),
  constraint veto_provider_credentials_key_version_check check (length(key_version) between 1 and 80)
);

create index if not exists veto_provider_credentials_active_idx
  on private.veto_provider_credentials(credential_reference, credential_version)
  where revoked_at is null;

alter table private.veto_provider_credentials enable row level security;
revoke all on private.veto_provider_credentials from public, anon, authenticated;

do $$ begin
  if exists(select 1 from pg_roles where rolname='veto_runtime') then
    grant select, insert, update, delete on private.veto_provider_credentials to veto_runtime;
    drop policy if exists veto_provider_credentials_runtime on private.veto_provider_credentials;
    create policy veto_provider_credentials_runtime
      on private.veto_provider_credentials
      for all
      to veto_runtime
      using (true)
      with check (true);
  end if;
end $$;

comment on table private.veto_provider_credentials is
  'AES-GCM encrypted provider credentials. Plaintext API keys/secrets must never be persisted in Postgres or exposed to ChatGPT.';

commit;
