create table if not exists veto.cross_asset_knowledge_dependency_assessments (
    id bigserial primary key,
    hypothesis_id text not null,
    context_key text not null,
    dependency_state text not null check (dependency_state in ('VALID','DEGRADED','INVALIDATED','UNRESOLVED')),
    original_confidence numeric not null,
    effective_confidence numeric not null,
    blocking_dependencies jsonb not null default '[]'::jsonb,
    degraded_dependencies jsonb not null default '[]'::jsonb,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_dependency_latest
    on veto.cross_asset_knowledge_dependency_assessments (hypothesis_id, context_key, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_dependency_assessment as
select distinct on (hypothesis_id, context_key)
    *
from veto.cross_asset_knowledge_dependency_assessments
order by hypothesis_id, context_key, created_at desc;

create table if not exists veto.cross_asset_knowledge_strategy_decisions (
    id bigserial primary key,
    strategy_id text not null,
    action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
    size_multiplier numeric not null,
    blocking_hypotheses jsonb not null default '[]'::jsonb,
    degraded_hypotheses jsonb not null default '[]'::jsonb,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_strategy_latest
    on veto.cross_asset_knowledge_strategy_decisions (strategy_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_strategy_decision as
select distinct on (strategy_id)
    *
from veto.cross_asset_knowledge_strategy_decisions
order by strategy_id, created_at desc;

create table if not exists veto.cross_asset_knowledge_propagation_runs (
    id bigserial primary key,
    context_key text not null,
    invalidated_hypotheses jsonb not null default '[]'::jsonb,
    degraded_hypotheses jsonb not null default '[]'::jsonb,
    cycles_detected jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_propagation_latest
    on veto.cross_asset_knowledge_propagation_runs (context_key, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_propagation_run as
select distinct on (context_key)
    *
from veto.cross_asset_knowledge_propagation_runs
order by context_key, created_at desc;
