create table if not exists veto.shadow_experiment_selection_bias_audits (
    audit_id uuid primary key default gen_random_uuid(),
    family_id text not null,
    challenger_id text,
    decision text not null check (decision in ('CLEAR','WATCH','BLOCK_PROMOTION')),
    incumbent_total integer not null,
    challenger_total integer not null,
    incumbent_missing_rate numeric not null,
    challenger_missing_rate numeric not null,
    missing_rate_gap numeric not null,
    max_stratum_missing_gap numeric not null,
    asymmetric_failure_reasons jsonb not null default '[]'::jsonb,
    reason text not null,
    calculated_at timestamptz not null default now()
);

create index if not exists idx_shadow_experiment_selection_bias_family
    on veto.shadow_experiment_selection_bias_audits (family_id, calculated_at desc);

create or replace view veto.shadow_experiment_latest_selection_bias as
select distinct on (family_id)
    family_id,
    challenger_id,
    decision,
    incumbent_total,
    challenger_total,
    incumbent_missing_rate,
    challenger_missing_rate,
    missing_rate_gap,
    max_stratum_missing_gap,
    asymmetric_failure_reasons,
    reason,
    calculated_at
from veto.shadow_experiment_selection_bias_audits
order by family_id, calculated_at desc;
