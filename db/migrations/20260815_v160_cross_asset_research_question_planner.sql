create table if not exists veto.cross_asset_research_question_plans (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    planner_version text not null default 'v160',
    global_research_risk_budget numeric not null,
    used_risk_budget numeric not null,
    remaining_risk_budget numeric not null,
    plan_payload jsonb not null
);

create index if not exists cross_asset_research_question_plans_created_idx
    on veto.cross_asset_research_question_plans (created_at desc);

create or replace view veto.latest_cross_asset_research_question_plan as
select *
from veto.cross_asset_research_question_plans
order by created_at desc
limit 1;
