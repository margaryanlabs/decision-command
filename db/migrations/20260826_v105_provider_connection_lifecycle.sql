begin;

alter table private.veto_provider_connections
  drop constraint if exists veto_provider_connections_status_check;

alter table private.veto_provider_connections
  add constraint veto_provider_connections_status_check
  check (status in ('PENDING','ACTIVE','DEGRADED','EXPIRED','REVOKED'));

alter table private.veto_provider_connections
  alter column status set default 'PENDING';

alter table private.veto_provider_connections
  add column if not exists verified_read_only_at timestamptz,
  add column if not exists rotated_at timestamptz;

comment on column private.veto_provider_connections.verified_read_only_at is
  'Set only after a trusted server-side verification confirms the provider credential is read-only.';
comment on column private.veto_provider_connections.rotated_at is
  'Timestamp of the most recent credential_reference/version rotation.';

commit;
