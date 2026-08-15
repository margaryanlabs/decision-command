create table if not exists veto.cross_asset_resilience_comparative_proofs (
    id bigserial primary key,
    redesign_id text not null,
    independent_stress_set_id text not null,
    state text not null check (state in ('PASS','WATCH','FAIL','INSUFFICIENT')),
    matched_scenarios jsonb not null default '[]'::jsonb,
    missing_scenarios jsonb not null default '[]'::jsonb,
    mean_strategy_loss_reduction numeric not null,
    mean_risk_weight_loss_reduction numeric not null,
    worst_after_strategy_loss numeric not null,
    worst_after_risk_weight_loss numeric not null,
    concentration_shift_detected boolean not null default false,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_resilience_comparative_proofs_latest
    on veto.cross_asset_resilience_comparative_proofs (redesign_id, created_at desc);

create or replace view veto.latest_cross_asset_resilience_comparative_proof as
select distinct on (redesign_id)
    *
from veto.cross_asset_resilience_comparative_proofs
order by redesign_id, created_at desc;

create table if not exists veto.cross_asset_resilience_comparative_admissions (
    id bigserial primary key,
    redesign_id text not null,
    action text not null check (action in ('ALLOW_REVALIDATION','RESEARCH_ONLY','BLOCK')),
    size_multiplier numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_resilience_comparative_admissions_latest
    on veto.cross_asset_resilience_comparative_admissions (redesign_id, created_at desc);
