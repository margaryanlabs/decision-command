create table if not exists veto.cross_asset_higher_order_promotion_audits (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  context_key text not null,
  successor_lineage_id text not null,
  bundle jsonb not null,
  paired_episodes integer not null,
  independent_windows integer not null,
  posterior_superiority numeric not null,
  cross_slice_positive_fraction numeric not null,
  temporal_pass boolean not null,
  censoring_pass boolean not null,
  balance_pass boolean not null,
  relapse_free boolean not null,
  decision_state text not null,
  shadow_size_cap numeric not null,
  reason text not null
);

create index if not exists cross_asset_higher_order_promotion_context_idx
  on veto.cross_asset_higher_order_promotion_audits (context_key, created_at desc);
