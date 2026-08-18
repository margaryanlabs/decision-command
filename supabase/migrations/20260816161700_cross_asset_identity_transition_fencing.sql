create table if not exists veto.cross_asset_context_transition_leases (
  exact_context_key text primary key,
  owner_id text not null,
  fencing_epoch bigint not null check (fencing_epoch > 0),
  lease_expires_at timestamptz not null,
  provenance_hash text not null unique,
  acquired_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table veto.cross_asset_context_identities
  add column if not exists fencing_epoch bigint;

create or replace function veto.acquire_context_transition_lease(
  p_exact_context_key text,
  p_owner_id text,
  p_ttl_seconds integer,
  p_provenance_hash text
) returns bigint
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_epoch bigint;
begin
  if p_ttl_seconds <= 0 then raise exception 'ttl must be positive'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_exact_context_key, 0));

  select fencing_epoch into v_epoch
  from veto.cross_asset_context_transition_leases
  where exact_context_key = p_exact_context_key
  for update;

  v_epoch := coalesce(v_epoch, 0) + 1;
  insert into veto.cross_asset_context_transition_leases(
    exact_context_key, owner_id, fencing_epoch, lease_expires_at, provenance_hash, acquired_at, updated_at
  ) values (
    p_exact_context_key, p_owner_id, v_epoch, now() + make_interval(secs => p_ttl_seconds), p_provenance_hash, now(), now()
  )
  on conflict (exact_context_key) do update set
    owner_id = excluded.owner_id,
    fencing_epoch = excluded.fencing_epoch,
    lease_expires_at = excluded.lease_expires_at,
    provenance_hash = excluded.provenance_hash,
    acquired_at = excluded.acquired_at,
    updated_at = now();
  return v_epoch;
end;
$$;

create or replace function veto.assert_context_transition_fence(
  p_exact_context_key text,
  p_owner_id text,
  p_fencing_epoch bigint
) returns void
language plpgsql
security definer
set search_path = veto, public
as $$
declare v veto.cross_asset_context_transition_leases%rowtype;
begin
  select * into v from veto.cross_asset_context_transition_leases where exact_context_key = p_exact_context_key for update;
  if not found then raise exception 'transition lease missing'; end if;
  if v.fencing_epoch <> p_fencing_epoch then raise exception 'stale fencing epoch'; end if;
  if v.owner_id <> p_owner_id then raise exception 'stale lease owner'; end if;
  if v.lease_expires_at <= now() then raise exception 'transition lease expired'; end if;
end;
$$;

create table if not exists veto.cross_asset_context_transition_fence_audits (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  exact_context_key text not null,
  owner_id text not null,
  presented_epoch bigint not null,
  authoritative_epoch bigint not null,
  fence_state text not null check (fence_state in ('OWNER','STALE_OWNER','EXPIRED','BLOCKED')),
  write_allowed boolean not null,
  reason text not null
);
