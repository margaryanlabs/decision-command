create table if not exists veto.cross_asset_mutation_synergy_stability_audits (
    id bigserial primary key,
    context_key text not null,
    lineage_id text not null,
    generation integer not null,
    left_dimension text not null,
    right_dimension text not null,
    stability_state text not null check (stability_state in ('STABLE','FRAGILE','COLLAPSED','INSUFFICIENT')),
    evaluated_slices integer not null,
    positive_interaction_fraction numeric not null,
    median_interaction_bps numeric not null,
    worst_interaction_bps numeric not null,
    worst_pair_edge_bps numeric not null,
    size_multiplier numeric not null,
    calculation_version text not null default 'v1',
    created_at timestamptz not null default now()
);

create index if not exists cross_asset_mutation_synergy_stability_idx
    on veto.cross_asset_mutation_synergy_stability_audits
    (context_key, lineage_id, generation, left_dimension, right_dimension, created_at desc);
