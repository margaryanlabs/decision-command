create table if not exists veto.cross_asset_knowledge_criticality_assessments (
    id bigserial primary key,
    hypothesis_id text not null,
    context_key text not null,
    state text not null check (state in ('LOW','MEDIUM','HIGH','SYSTEMIC')),
    direct_downstream_claims integer not null,
    transitive_downstream_claims integer not null,
    dependent_strategies integer not null,
    dependent_risk_weight numeric not null,
    blast_radius_score numeric not null,
    max_drift_tolerance numeric not null,
    max_revalidation_age_hours integer not null,
    required_independent_windows integer not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_criticality_latest
    on veto.cross_asset_knowledge_criticality_assessments (hypothesis_id, context_key, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_criticality as
select distinct on (hypothesis_id, context_key) *
from veto.cross_asset_knowledge_criticality_assessments
order by hypothesis_id, context_key, created_at desc;

create table if not exists veto.cross_asset_knowledge_monitoring_decisions (
    id bigserial primary key,
    hypothesis_id text not null,
    monitoring_state text not null check (monitoring_state in ('FRESH','WATCH','STALE','CRITICAL_DRIFT','INSUFFICIENT')),
    size_multiplier numeric not null,
    requires_revalidation boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_monitoring_latest
    on veto.cross_asset_knowledge_monitoring_decisions (hypothesis_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_monitoring_decision as
select distinct on (hypothesis_id) *
from veto.cross_asset_knowledge_monitoring_decisions
order by hypothesis_id, created_at desc;
