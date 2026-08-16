create table if not exists veto.cross_asset_canary_cohort_comparisons (
    id bigserial primary key,
    change_id text not null,
    canary_stage text not null,
    verdict text not null check (verdict in ('IMPROVED','NEUTRAL','DEGRADED','INSUFFICIENT','CONTAMINATED')),
    paired_windows integer not null,
    control_edge_bps numeric not null,
    canary_edge_bps numeric not null,
    incremental_edge_bps numeric not null,
    incremental_cost_bps numeric not null,
    incremental_loss_bps numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_canary_cohort_latest
    on veto.cross_asset_canary_cohort_comparisons (change_id, created_at desc);

create or replace view veto.latest_cross_asset_canary_cohort_comparison as
select distinct on (change_id)
    *
from veto.cross_asset_canary_cohort_comparisons
order by change_id, created_at desc;

create table if not exists veto.cross_asset_canary_cohort_gate_decisions (
    id bigserial primary key,
    change_id text not null,
    action text not null check (action in ('HOLD','ADVANCE_OK','ROLLBACK','BLOCK')),
    size_multiplier numeric not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_canary_cohort_gate_latest
    on veto.cross_asset_canary_cohort_gate_decisions (change_id, created_at desc);
