create table if not exists veto.cross_asset_change_preflight_assessments (
    id bigserial primary key,
    change_id text not null,
    change_kind text not null,
    current_snapshot_id text not null,
    current_proof_id text,
    decision text not null check (decision in ('ALLOW','SHADOW_VALIDATE','RESTRESS_REQUIRED','BLOCK')),
    invalidates_existing_proof boolean not null,
    projected_risk_growth numeric not null,
    required_shadow_validations jsonb not null default '[]'::jsonb,
    required_stress_scenarios jsonb not null default '[]'::jsonb,
    current_provider_topology_hash text not null,
    projected_provider_topology_hash text not null,
    current_strategy_universe_hash text not null,
    projected_strategy_universe_hash text not null,
    current_dependency_graph_hash text not null,
    projected_dependency_graph_hash text not null,
    current_context_schema_hash text not null,
    projected_context_schema_hash text not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_change_preflight_latest
    on veto.cross_asset_change_preflight_assessments (change_id, created_at desc);

create table if not exists veto.cross_asset_change_execution_decisions (
    id bigserial primary key,
    change_id text not null,
    decision text not null check (decision in ('APPLY','RESEARCH_ONLY','RESTRESS_ONLY','BLOCK')),
    size_multiplier numeric not null,
    missing_validations jsonb not null default '[]'::jsonb,
    missing_stress_scenarios jsonb not null default '[]'::jsonb,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_change_execution_latest
    on veto.cross_asset_change_execution_decisions (change_id, created_at desc);

create or replace view veto.latest_cross_asset_change_preflight as
select distinct on (change_id) *
from veto.cross_asset_change_preflight_assessments
order by change_id, created_at desc;

create or replace view veto.latest_cross_asset_change_execution_decision as
select distinct on (change_id) *
from veto.cross_asset_change_execution_decisions
order by change_id, created_at desc;
