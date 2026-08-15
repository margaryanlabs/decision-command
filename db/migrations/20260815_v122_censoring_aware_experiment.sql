create schema if not exists veto;

create table if not exists veto.shadow_experiment_censoring_assessments (
    id uuid primary key default gen_random_uuid(),
    family_id text not null,
    challenger_id text,
    observed_mean_bps numeric not null,
    pessimistic_mean_bps numeric not null,
    unresolved_rate numeric not null,
    sample_size integer not null,
    decision text not null check (decision in ('PASS','WATCH','BLOCK')),
    reason text not null,
    assessed_at timestamptz not null default now()
);

create index if not exists shadow_experiment_censoring_family_idx
    on veto.shadow_experiment_censoring_assessments (family_id, assessed_at desc);

create or replace view veto.shadow_experiment_latest_censoring as
select distinct on (family_id, challenger_id)
    family_id,
    challenger_id,
    observed_mean_bps,
    pessimistic_mean_bps,
    unresolved_rate,
    sample_size,
    decision,
    reason,
    assessed_at
from veto.shadow_experiment_censoring_assessments
order by family_id, challenger_id, assessed_at desc;
