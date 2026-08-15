create table if not exists veto.cross_asset_higher_order_interaction_audits (
  id uuid primary key default gen_random_uuid(),
  successor_context_id uuid not null,
  components text[] not null,
  interaction_order smallint not null check (interaction_order in (3,4)),
  interaction_edge_bps numeric not null,
  coalition_edge_bps numeric not null,
  positive_synergy boolean not null default false,
  destructive_interaction boolean not null default false,
  attribution_state text not null check (attribution_state in ('COMPLETE','INSUFFICIENT','CONFOUNDED')),
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_higher_order_interaction_context
  on veto.cross_asset_higher_order_interaction_audits(successor_context_id, created_at desc);

create index if not exists idx_cross_asset_higher_order_interaction_bundle
  on veto.cross_asset_higher_order_interaction_audits using gin(components);

comment on table veto.cross_asset_higher_order_interaction_audits is
  'Durable audit trail for exact bounded third/fourth-order successor mutation interactions; research governance only.';
