create table if not exists veto.cross_asset_context_transition_recovery_decisions (
    id uuid primary key default gen_random_uuid(),
    change_id text not null,
    symbol text not null,
    assessed_at timestamptz not null default now(),
    recovery_state text not null,
    stable_windows integer not null,
    required_stable_windows integer not null,
    target_context text,
    allow_risk_restore boolean not null,
    provenance_hashes text[] not null default '{}',
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_context_transition_recovery_latest
    on veto.cross_asset_context_transition_recovery_decisions(change_id, symbol, assessed_at desc);

create or replace view veto.latest_cross_asset_context_transition_recovery_decisions as
select distinct on (change_id, symbol)
    *
from veto.cross_asset_context_transition_recovery_decisions
order by change_id, symbol, assessed_at desc;
