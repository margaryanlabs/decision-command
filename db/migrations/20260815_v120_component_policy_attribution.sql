create schema if not exists veto;

create table if not exists veto.policy_component_attributions (
    id bigserial primary key,
    policy_id text not null,
    exchange text not null,
    symbol text not null,
    primary_regime text not null,
    component text not null check (component in ('ENTRY','SIZE','STOP','TARGET','REGIME_FILTER','VENUE','UNKNOWN')),
    sample_size integer not null,
    improvement_bps numeric not null,
    improvement_rate numeric not null,
    confidence numeric not null,
    reason text not null,
    metadata jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
);

create index if not exists idx_policy_component_attributions_lookup
    on veto.policy_component_attributions(policy_id, exchange, symbol, primary_regime, created_at desc);

create table if not exists veto.policy_component_challengers (
    id bigserial primary key,
    incumbent_policy_id text not null,
    challenger_policy_id text,
    changed_component text not null,
    shadow_allocation_cap numeric not null default 0,
    status text not null default 'PROPOSED' check (status in ('PROPOSED','SHADOW','REJECTED','PROMOTED')),
    reason text not null,
    candidate jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists idx_policy_component_challengers_incumbent
    on veto.policy_component_challengers(incumbent_policy_id, created_at desc);
