create schema if not exists veto;

create table if not exists veto.cross_asset_sequential_look_snapshots (
    id bigserial primary key,
    experiment_id text not null,
    sample_size integer not null,
    dataset_snapshot_id text not null,
    snapshot_hash text not null,
    episode_count integer not null,
    created_at timestamptz not null default now(),
    unique (experiment_id, dataset_snapshot_id),
    unique (experiment_id, sample_size, snapshot_hash)
);

create table if not exists veto.cross_asset_sequential_peeking_audits (
    id bigserial primary key,
    experiment_id text not null,
    state text not null check (state in ('CLEAR','INVALID','CONTAMINATED')),
    audited_looks integer not null,
    snapshot_hashes jsonb not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_sequential_peeking_audits_experiment
    on veto.cross_asset_sequential_peeking_audits (experiment_id, created_at desc);
