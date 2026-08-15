create table if not exists veto.cross_asset_higher_order_inheritance_audits (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  context_key text not null,
  successor_lineage_id text not null,
  interaction_state text not null,
  inheritance_state text not null,
  atomic_bundles jsonb not null default '[]'::jsonb,
  blocked_bundles jsonb not null default '[]'::jsonb,
  stability jsonb not null default '[]'::jsonb,
  upstream_research_cap numeric not null,
  final_research_cap numeric not null,
  reason text not null
);

create index if not exists cross_asset_higher_order_inheritance_context_idx
  on veto.cross_asset_higher_order_inheritance_audits (context_key, created_at desc);
