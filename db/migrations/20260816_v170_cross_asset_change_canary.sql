create table if not exists veto.cross_asset_change_canary_decisions (
    id bigserial primary key,
    change_id text not null,
    current_stage text not null check (current_stage in ('SHADOW','ONE_PERCENT','FIVE_PERCENT','CONTROLLED')),
    action text not null check (action in ('HOLD','ADVANCE','ROLLBACK','BLOCK')),
    next_stage text not null check (next_stage in ('SHADOW','ONE_PERCENT','FIVE_PERCENT','CONTROLLED')),
    max_allocation numeric not null,
    observed_episodes integer not null,
    independent_windows integer not null,
    expected_cost_bps numeric not null,
    realized_cost_bps numeric not null,
    expected_loss_bps numeric not null,
    realized_loss_bps numeric not null,
    behavior_divergence numeric not null,
    safety_invariants_ok boolean not null,
    reconciliation_ok boolean not null,
    protective_orders_ok boolean not null,
    provenance_valid boolean not null,
    reason text not null,
    created_at timestamptz not null default now()
);

create index if not exists idx_cross_asset_change_canary_latest
    on veto.cross_asset_change_canary_decisions (change_id, created_at desc);

create or replace view veto.latest_cross_asset_change_canary_decision as
select distinct on (change_id)
    *
from veto.cross_asset_change_canary_decisions
order by change_id, created_at desc;
