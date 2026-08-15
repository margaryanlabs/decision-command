create table if not exists veto.cross_asset_slice_recovery_assessments (
    id bigserial primary key,
    created_at timestamptz not null default now(),
    source_asset text not null,
    target_asset text not null,
    event_type text not null,
    volatility text not null,
    liquidity text not null,
    session text not null,
    impulse text not null,
    recovery_state text not null,
    posterior_alive numeric not null,
    fresh_sample_size integer not null,
    holdout_passed boolean not null,
    size_multiplier numeric not null,
    reason text not null,
    calculation_version text not null default 'slice-recovery-v1'
);

create index if not exists idx_cross_asset_slice_recovery_lookup
    on veto.cross_asset_slice_recovery_assessments (
        source_asset, target_asset, event_type, volatility, liquidity, session, impulse, created_at desc
    );

create or replace view veto.latest_cross_asset_slice_recovery_assessment as
select distinct on (source_asset, target_asset, event_type, volatility, liquidity, session, impulse)
    *
from veto.cross_asset_slice_recovery_assessments
order by source_asset, target_asset, event_type, volatility, liquidity, session, impulse, created_at desc, id desc;
