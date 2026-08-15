create table if not exists veto.cross_asset_resilience_proof_aging_assessments (
    id bigserial primary key,
    proof_id text not null,
    state text not null check (state in ('FRESH','AGING','STALE','INVALIDATED','INSUFFICIENT')),
    age_hours numeric not null,
    risk_weight_growth numeric not null,
    invalidation_reasons jsonb not null default '[]'::jsonb,
    max_size_multiplier numeric not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_resilience_proof_aging_latest
    on veto.cross_asset_resilience_proof_aging_assessments (proof_id, created_at desc);

create or replace view veto.latest_cross_asset_resilience_proof_aging_assessment as
select distinct on (proof_id)
    *
from veto.cross_asset_resilience_proof_aging_assessments
order by proof_id, created_at desc;

create table if not exists veto.cross_asset_continuous_resilience_validation_decisions (
    id bigserial primary key,
    action text not null check (action in ('KEEP','REDUCE','RESTRESS','BLOCK')),
    size_multiplier numeric not null,
    reasons jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now()
);
