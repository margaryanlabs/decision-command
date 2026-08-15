create table if not exists veto.cross_asset_mutation_synergy_audits (
    id bigserial primary key,
    context_key text not null,
    lineage_id text not null,
    generation integer not null,
    left_dimension text not null,
    right_dimension text not null,
    standalone_left_bps numeric not null,
    standalone_right_bps numeric not null,
    pair_edge_bps numeric not null,
    interaction_edge_bps numeric not null,
    synergistic boolean not null default false,
    antagonistic boolean not null default false,
    assessment_state text not null check (assessment_state in ('COMPLETE','INSUFFICIENT','CONFOUNDED')),
    calculation_version text not null default 'v1',
    created_at timestamptz not null default now()
);

create index if not exists cross_asset_mutation_synergy_context_idx
    on veto.cross_asset_mutation_synergy_audits (context_key, lineage_id, generation, created_at desc);

create or replace view veto.latest_cross_asset_mutation_synergy as
select distinct on (context_key, lineage_id, generation, left_dimension, right_dimension)
    *
from veto.cross_asset_mutation_synergy_audits
order by context_key, lineage_id, generation, left_dimension, right_dimension, created_at desc, id desc;
