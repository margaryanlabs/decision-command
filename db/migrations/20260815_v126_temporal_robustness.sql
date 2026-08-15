create table if not exists veto.shadow_experiment_temporal_robustness_audits (
  id bigserial primary key,
  family_id text not null,
  challenger_id text not null,
  decision text not null check (decision in ('PASS','WATCH','BLOCK')),
  sample_size integer not null,
  period_count integer not null,
  overall_mean_bps numeric not null,
  worst_excluded_mean_bps numeric not null,
  fragile_periods jsonb not null default '[]'::jsonb,
  reason text not null,
  evaluated_at timestamptz not null default now()
);

create index if not exists idx_shadow_temporal_audit_lookup
  on veto.shadow_experiment_temporal_robustness_audits (family_id, challenger_id, evaluated_at desc);

create or replace view veto.shadow_experiment_latest_temporal_robustness as
select distinct on (family_id, challenger_id)
  family_id,
  challenger_id,
  decision,
  sample_size,
  period_count,
  overall_mean_bps,
  worst_excluded_mean_bps,
  fragile_periods,
  reason,
  evaluated_at
from veto.shadow_experiment_temporal_robustness_audits
order by family_id, challenger_id, evaluated_at desc;
