create table if not exists veto.cross_asset_context_identity_transitions (
  transition_key text primary key,
  exact_context_key text not null,
  old_identity_id text not null references veto.cross_asset_context_identities(identity_id),
  new_identity_id text not null references veto.cross_asset_context_identities(identity_id),
  transition_type text not null check (transition_type in ('SPLIT','MERGE','RECLASSIFY')),
  provenance_hash text not null unique,
  state text not null check (state in ('APPLIED','RECONCILE','BLOCKED')),
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  unique (old_identity_id, new_identity_id),
  check (old_identity_id <> new_identity_id)
);

create or replace function veto.apply_context_identity_transition(
  p_transition_key text,
  p_exact_context_key text,
  p_old_identity_id text,
  p_new_identity_id text,
  p_transition_type text,
  p_transition_reason text,
  p_provenance_hash text
) returns text
language plpgsql
security definer
set search_path = veto, public
as $$
declare
  v_existing veto.cross_asset_context_identity_transitions%rowtype;
  v_old veto.cross_asset_context_identities%rowtype;
begin
  if p_transition_key is null or p_transition_key = '' or p_provenance_hash is null or p_provenance_hash = '' then
    raise exception 'transition key and provenance are required';
  end if;
  if p_old_identity_id = p_new_identity_id then
    raise exception 'new identity must differ from old identity';
  end if;

  select * into v_existing
  from veto.cross_asset_context_identity_transitions
  where transition_key = p_transition_key
  for update;

  if found then
    if v_existing.old_identity_id = p_old_identity_id
       and v_existing.new_identity_id = p_new_identity_id
       and v_existing.state = 'APPLIED' then
      return 'IDEMPOTENT';
    end if;
    raise exception 'transition key already used with conflicting or incomplete payload';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_exact_context_key, 0));

  select * into v_old
  from veto.cross_asset_context_identities
  where identity_id = p_old_identity_id
  for update;

  if not found or v_old.exact_context_key <> p_exact_context_key or v_old.identity_state <> 'ACTIVE' then
    raise exception 'old identity must exist, match context, and be ACTIVE';
  end if;

  insert into veto.cross_asset_context_identities(
    identity_id, exact_context_key, identity_state, parent_identity_id,
    transition_type, transition_reason, provenance_hash
  ) values (
    p_new_identity_id, p_exact_context_key, 'RESEARCH', p_old_identity_id,
    p_transition_type, p_transition_reason, p_provenance_hash
  )
  on conflict (identity_id) do nothing;

  update veto.cross_asset_context_identities
  set identity_state = 'DEPRECATED', deprecated_at = now()
  where identity_id = p_old_identity_id and identity_state = 'ACTIVE';

  update veto.cross_asset_context_identities
  set identity_state = 'ACTIVE'
  where identity_id = p_new_identity_id
    and exact_context_key = p_exact_context_key
    and parent_identity_id = p_old_identity_id;

  if not exists (
    select 1 from veto.cross_asset_context_identities
    where identity_id = p_new_identity_id and identity_state = 'ACTIVE'
  ) then
    raise exception 'new identity activation failed';
  end if;

  insert into veto.cross_asset_context_identity_transitions(
    transition_key, exact_context_key, old_identity_id, new_identity_id,
    transition_type, provenance_hash, state, applied_at
  ) values (
    p_transition_key, p_exact_context_key, p_old_identity_id, p_new_identity_id,
    p_transition_type, p_provenance_hash, 'APPLIED', now()
  );

  return 'APPLIED';
end;
$$;

create index if not exists idx_context_identity_transition_context
  on veto.cross_asset_context_identity_transitions(exact_context_key, created_at desc);
