create schema if not exists veto;

create table if not exists veto.shadow_experiment_robustness_audits (
  id bigserial primary key,
  family_id text not null,
  challenger_id text not null,
  decision text not null check (decision in ('PASS','WATCH','BLOCK')),
  total_n integer not null,
  stratum_count integer not null,
  overall_mean_bps numeric not null,
  worst_excluded_mean_bps numeric not null,
  worst_excluded_stratum jsonb,
  fragile_strata jsonb not null default '[]'::jsonb,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists shadow_experiment_robustness_family_idx
  on veto.shadow_experiment_robustness_audits (family_id, challenger_id, created_at desc);

create or replace view veto.shadow_experiment_latest_robustness as
select distinct on (family_id, challenger_id)
  id, family_id, challenger_id, decision, total_n, stratum_count,
  overall_mean_bps, worst_excluded_mean_bps, worst_excluded_stratum,
  fragile_strata, reason, created_at
from veto.shadow_experiment_robustness_audits
order by family_id, challenger_id, created_at desc, id desc;
