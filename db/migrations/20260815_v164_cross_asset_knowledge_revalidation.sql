create table if not exists veto.cross_asset_knowledge_revalidation_assessments (
    id bigserial primary key,
    hypothesis_id text not null,
    state text not null check (state in ('BLOCKED','ROOT_RECOVERING','DEPENDENCY_RECOVERING','PROBATION','RESTORED')),
    allowance_multiplier numeric not null,
    fresh_samples integer,
    independent_windows integer,
    posterior_strength numeric,
    holdout_pass boolean,
    temporal_pass boolean,
    provenance_valid boolean,
    parent_restored boolean,
    prior_relapses integer not null default 0,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_revalidation_latest
    on veto.cross_asset_knowledge_revalidation_assessments (hypothesis_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_revalidation as
select distinct on (hypothesis_id)
    *
from veto.cross_asset_knowledge_revalidation_assessments
order by hypothesis_id, created_at desc;

create table if not exists veto.cross_asset_knowledge_strategy_recovery_decisions (
    id bigserial primary key,
    strategy_id text not null,
    action text not null check (action in ('NO_TRADE','REDUCE','ALLOW')),
    size_multiplier numeric not null,
    blocking_hypotheses jsonb not null default '[]'::jsonb,
    probation_hypotheses jsonb not null default '[]'::jsonb,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_strategy_recovery_latest
    on veto.cross_asset_knowledge_strategy_recovery_decisions (strategy_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_strategy_recovery_decision as
select distinct on (strategy_id)
    *
from veto.cross_asset_knowledge_strategy_recovery_decisions
order by strategy_id, created_at desc;
