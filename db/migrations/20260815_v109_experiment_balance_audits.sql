create schema if not exists veto;

create table if not exists veto.shadow_experiment_balance_audits (
    id bigserial primary key,
    family_id text not null,
    assessed_at timestamptz not null default now(),
    decision text not null check (decision in ('BALANCED','REBALANCE','PAUSE')),
    total_incumbent integer not null default 0,
    total_challenger integer not null default 0,
    max_stratum_gap numeric(18,8) not null default 0,
    underrepresented_strata jsonb not null default '[]'::jsonb,
    reason text not null,
    calculation_version text not null default 'experiment-balance-v1'
);

create index if not exists idx_shadow_experiment_balance_audits_family_time
    on veto.shadow_experiment_balance_audits (family_id, assessed_at desc);

create or replace view veto.shadow_experiment_latest_balance as
select distinct on (family_id)
    family_id,
    assessed_at,
    decision,
    total_incumbent,
    total_challenger,
    max_stratum_gap,
    underrepresented_strata,
    reason,
    calculation_version
from veto.shadow_experiment_balance_audits
order by family_id, assessed_at desc;
