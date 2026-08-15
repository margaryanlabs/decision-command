create table if not exists veto.cross_asset_resilience_risk_migration_assessments (
    id bigserial primary key,
    redesign_id text not null,
    state text not null check (state in ('STABLE','IMPROVED','MIGRATED','INSUFFICIENT')),
    before_hhi numeric not null,
    after_hhi numeric not null,
    before_dominant_scenario text,
    after_dominant_scenario text,
    after_dominant_share numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_resilience_risk_migration_latest
    on veto.cross_asset_resilience_risk_migration_assessments (redesign_id, created_at desc);

create table if not exists veto.cross_asset_post_redesign_architecture_decisions (
    id bigserial primary key,
    redesign_id text not null,
    action text not null check (action in ('READY_FOR_REVALIDATION','RESEARCH_ONLY','BLOCK')),
    size_multiplier numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_post_redesign_architecture_latest
    on veto.cross_asset_post_redesign_architecture_decisions (redesign_id, created_at desc);
