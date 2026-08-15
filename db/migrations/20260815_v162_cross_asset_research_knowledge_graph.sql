create schema if not exists veto;

create table if not exists veto.cross_asset_research_knowledge_nodes (
    id bigserial primary key,
    hypothesis_id text not null,
    context_key text not null,
    state text not null check (state in ('SUPPORTED','REFUTED','CONTESTED','UNRESOLVED')),
    support_weight numeric not null default 0,
    refute_weight numeric not null default 0,
    confidence numeric not null default 0,
    supporting_evidence_ids jsonb not null default '[]'::jsonb,
    refuting_evidence_ids jsonb not null default '[]'::jsonb,
    unresolved_reason text,
    calculated_at timestamptz not null default now(),
    calculation_version text not null default 'v1'
);

create index if not exists idx_cross_asset_research_knowledge_nodes_lookup
    on veto.cross_asset_research_knowledge_nodes (hypothesis_id, context_key, calculated_at desc);

create table if not exists veto.cross_asset_research_knowledge_evidence (
    id bigserial primary key,
    evidence_id text not null unique,
    hypothesis_id text not null,
    experiment_id text not null,
    context_key text not null,
    direction text not null check (direction in ('SUPPORT','REFUTE')),
    posterior_strength numeric not null,
    effect_bps numeric not null,
    independent_periods integer not null,
    provenance_hash text not null,
    created_at timestamptz not null default now()
);

create unique index if not exists idx_cross_asset_research_knowledge_evidence_provenance
    on veto.cross_asset_research_knowledge_evidence (hypothesis_id, context_key, provenance_hash);

create table if not exists veto.cross_asset_research_knowledge_edges (
    id bigserial primary key,
    source_hypothesis_id text not null,
    target_hypothesis_id text not null,
    relation text not null check (relation in ('SUPPORTS','CONTRADICTS','DEPENDS_ON','REFINES')),
    confidence numeric not null,
    context_key text not null,
    created_at timestamptz not null default now(),
    unique (source_hypothesis_id, target_hypothesis_id, relation, context_key)
);

create table if not exists veto.cross_asset_knowledge_generated_questions (
    id bigserial primary key,
    question_id text not null,
    hypothesis_id text not null,
    context_key text not null,
    reason text not null check (reason in ('CONTESTED','UNRESOLVED','CONTEXT_DRIFT','TRANSFER_GAP')),
    uncertainty_mass numeric not null,
    decision_impact numeric not null,
    priority_score numeric not null,
    rationale text not null,
    generated_at timestamptz not null default now()
);

create or replace view veto.latest_cross_asset_research_knowledge_nodes as
select distinct on (hypothesis_id, context_key) *
from veto.cross_asset_research_knowledge_nodes
order by hypothesis_id, context_key, calculated_at desc, id desc;
