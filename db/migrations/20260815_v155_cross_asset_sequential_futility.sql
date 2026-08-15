create schema if not exists veto;

create table if not exists veto.cross_asset_sequential_futility_decisions (
    id bigserial primary key,
    experiment_id text not null,
    look_index integer not null,
    total_planned_looks integer not null,
    state text not null check (state in ('CONTINUE','FUTILITY','HARM','NOT_APPLICABLE')),
    effect_bps numeric not null,
    posterior_probability_material_edge numeric not null,
    expected_downside_bps numeric not null,
    reversal_probability numeric not null,
    size_multiplier numeric not null,
    terminate_experiment boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_sequential_futility_experiment
    on veto.cross_asset_sequential_futility_decisions (experiment_id, created_at desc);
