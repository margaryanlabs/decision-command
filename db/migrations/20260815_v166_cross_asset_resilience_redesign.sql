create table if not exists veto.cross_asset_resilience_redesign_plans (
    id bigserial primary key,
    plan_state text not null check (plan_state in ('READY','PARTIAL','INSUFFICIENT')),
    selected_actions jsonb not null default '[]'::jsonb,
    expected_strategy_loss_reduction numeric not null,
    expected_risk_weight_loss_reduction numeric not null,
    total_research_risk_cost numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create table if not exists veto.cross_asset_resilience_action_validations (
    id bigserial primary key,
    action_id text not null,
    action_state text not null check (action_state in ('PLANNED','RESEARCHING','VALIDATED','FAILED')),
    posterior_strength numeric not null,
    independent_windows integer not null,
    holdout_pass boolean not null,
    provenance_pass boolean not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_resilience_action_latest
    on veto.cross_asset_resilience_action_validations (action_id, created_at desc);

create or replace view veto.latest_cross_asset_resilience_action_validation as
select distinct on (action_id)
    *
from veto.cross_asset_resilience_action_validations
order by action_id, created_at desc;

create table if not exists veto.cross_asset_resilience_redesign_decisions (
    id bigserial primary key,
    decision text not null check (decision in ('BLOCK','RESEARCH_ONLY','READY_FOR_RESTRESS')),
    size_multiplier numeric not null,
    pending_action_ids jsonb not null default '[]'::jsonb,
    failed_action_ids jsonb not null default '[]'::jsonb,
    reason text not null,
    created_at timestamptz not null default now()
);
