create schema if not exists veto;

create table if not exists veto.cross_asset_sequential_experiment_plans (
    id bigserial primary key,
    experiment_id text not null,
    registration_hash text not null,
    planned_sample_looks jsonb not null,
    family_alpha numeric not null,
    min_effect_bps numeric not null,
    min_samples_for_decision integer not null,
    created_at timestamptz not null default now(),
    unique (experiment_id, registration_hash)
);

create table if not exists veto.cross_asset_sequential_testing_audits (
    id bigserial primary key,
    experiment_id text not null,
    registration_hash text not null,
    state text not null check (state in ('PASS','CONTINUE','INVALID','EXHAUSTED')),
    current_look_index integer not null,
    total_planned_looks integer not null,
    per_look_alpha numeric not null,
    alpha_spent_if_stopped numeric not null,
    early_stop boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create table if not exists veto.cross_asset_sequential_promotion_decisions (
    id bigserial primary key,
    experiment_id text not null,
    state text not null check (state in ('BLOCK','CONFIRM_ONLY','STANDARD_SHADOW')),
    size_multiplier numeric not null,
    may_enter_standard_shadow_governance boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_sequential_testing_audits_experiment
    on veto.cross_asset_sequential_testing_audits (experiment_id, created_at desc);

create index if not exists idx_cross_asset_sequential_promotion_experiment
    on veto.cross_asset_sequential_promotion_decisions (experiment_id, created_at desc);
