create table if not exists veto.cross_asset_context_identities (
  identity_id text primary key,
  exact_context_key text not null,
  identity_state text not null check (identity_state in ('ACTIVE','DEPRECATED','RESEARCH','BLOCKED')),
  parent_identity_id text references veto.cross_asset_context_identities(identity_id),
  transition_type text not null check (transition_type in ('ROOT','SPLIT','MERGE','RECLASSIFY')),
  transition_reason text not null,
  provenance_hash text not null unique,
  created_at timestamptz not null default now(),
  deprecated_at timestamptz,
  check ((transition_type = 'ROOT' and parent_identity_id is null) or (transition_type <> 'ROOT' and parent_identity_id is not null))
);

create unique index if not exists uq_cross_asset_context_single_active
  on veto.cross_asset_context_identities(exact_context_key)
  where identity_state = 'ACTIVE';

create index if not exists idx_cross_asset_context_identity_parent
  on veto.cross_asset_context_identities(parent_identity_id);

create table if not exists veto.cross_asset_context_identity_registry_audits (
  id uuid primary key default gen_random_uuid(),
  observed_at timestamptz not null default now(),
  exact_context_key text not null,
  registry_state text not null check (registry_state in ('VALID','CONFLICT','CONTAMINATED')),
  active_identity_id text,
  lineage_depth integer not null default 0,
  reason text not null
);

create or replace view veto.cross_asset_active_context_identities as
select * from veto.cross_asset_context_identities where identity_state = 'ACTIVE';
