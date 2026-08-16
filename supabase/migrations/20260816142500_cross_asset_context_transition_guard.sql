create table if not exists veto.cross_asset_context_transition_assessments (
    id uuid primary key default gen_random_uuid(),
    change_id text not null,
    symbol text not null,
    observed_at timestamptz not null default now(),
    top_context text,
    runner_up_context text,
    top_probability double precision not null,
    probability_gap double precision not null,
    entropy_proxy double precision not null,
    transition_state text not null,
    transition_action text not null,
    size_multiplier double precision not null,
    provenance_hash text,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_context_transition_latest
    on veto.cross_asset_context_transition_assessments(change_id, symbol, observed_at desc);

create or replace view veto.latest_cross_asset_context_transition_assessments as
select distinct on (change_id, symbol)
    *
from veto.cross_asset_context_transition_assessments
order by change_id, symbol, observed_at desc;
