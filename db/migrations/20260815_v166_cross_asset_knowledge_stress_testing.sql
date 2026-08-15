create table if not exists veto.cross_asset_knowledge_stress_assessments (
    id bigserial primary key,
    scenario_id text not null,
    stress_type text not null,
    verdict text not null check (verdict in ('RESILIENT','FRAGILE','SYSTEMIC_FAILURE')),
    directly_failed_hypotheses jsonb not null default '[]'::jsonb,
    affected_hypotheses jsonb not null default '[]'::jsonb,
    disabled_strategies jsonb not null default '[]'::jsonb,
    strategy_disable_fraction numeric not null,
    lost_risk_weight numeric not null,
    lost_risk_fraction numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_stress_latest
    on veto.cross_asset_knowledge_stress_assessments (scenario_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_stress_assessment as
select distinct on (scenario_id) *
from veto.cross_asset_knowledge_stress_assessments
order by scenario_id, created_at desc;

create table if not exists veto.cross_asset_knowledge_stress_admission_decisions (
    id bigserial primary key,
    scenario_id text not null,
    action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
    size_multiplier numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);
