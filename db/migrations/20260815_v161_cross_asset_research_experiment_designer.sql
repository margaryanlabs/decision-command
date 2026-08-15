create table if not exists veto.cross_asset_research_experiment_designs (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    designer_version text not null default 'v161',
    question_id text not null,
    state text not null,
    risk_fingerprint text,
    max_risk_multiplier numeric not null default 0,
    required_episodes integer not null default 0,
    scheduled_looks jsonb not null default '[]'::jsonb,
    design_payload jsonb not null
);

create index if not exists cross_asset_research_experiment_designs_question_idx
    on veto.cross_asset_research_experiment_designs (question_id, created_at desc);

create or replace view veto.latest_cross_asset_research_experiment_designs as
select distinct on (question_id) *
from veto.cross_asset_research_experiment_designs
order by question_id, created_at desc;
