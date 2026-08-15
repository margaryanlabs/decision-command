create table if not exists veto.offline_policy_evaluations (
    id bigserial primary key,
    exchange text not null,
    symbol text not null,
    primary_regime text not null,
    policy_name text not null,
    train_n integer not null,
    eval_n integer not null,
    train_mean_bps numeric not null,
    eval_mean_bps numeric not null,
    eval_win_rate numeric not null,
    eval_drawdown_bps numeric not null,
    stability_ratio numeric not null,
    action text not null check (action in ('ALLOW','REDUCE','NO_TRADE')),
    reason text not null,
    policy jsonb not null,
    evaluated_at timestamptz not null default now()
);

create index if not exists offline_policy_eval_slice_idx
    on veto.offline_policy_evaluations(exchange,symbol,primary_regime,evaluated_at desc);

create table if not exists veto.shadow_policy_registry (
    id bigserial primary key,
    exchange text not null,
    symbol text not null,
    primary_regime text not null,
    policy_name text not null,
    role text not null check (role in ('CHALLENGER','CHAMPION','REJECTED')),
    allocation_cap numeric not null default 0,
    source_evaluation_id bigint references veto.offline_policy_evaluations(id),
    version integer not null default 1,
    activated_at timestamptz not null default now(),
    revoked_at timestamptz,
    metadata jsonb not null default '{}'::jsonb
);

create unique index if not exists shadow_policy_one_active_role_idx
    on veto.shadow_policy_registry(exchange,symbol,primary_regime,policy_name)
    where revoked_at is null;

create or replace view veto.shadow_policy_active as
select distinct on (exchange,symbol,primary_regime,policy_name)
       exchange,symbol,primary_regime,policy_name,role,allocation_cap,version,activated_at,metadata
from veto.shadow_policy_registry
where revoked_at is null
order by exchange,symbol,primary_regime,policy_name,version desc,activated_at desc;
