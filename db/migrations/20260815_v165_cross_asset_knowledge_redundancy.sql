create table if not exists veto.cross_asset_knowledge_redundancy_assessments (
    id bigserial primary key,
    hypothesis_id text not null,
    state text not null check (state in ('RESILIENT','THIN','SINGLE_POINT','INSUFFICIENT')),
    independent_support_groups integer not null,
    strongest_support_confidence numeric not null,
    research_cap_multiplier numeric not null,
    requires_alternative_path boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_knowledge_redundancy_latest
    on veto.cross_asset_knowledge_redundancy_assessments (hypothesis_id, created_at desc);

create or replace view veto.latest_cross_asset_knowledge_redundancy_assessment as
select distinct on (hypothesis_id) *
from veto.cross_asset_knowledge_redundancy_assessments
order by hypothesis_id, created_at desc;
