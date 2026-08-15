create table if not exists veto.shadow_experiment_event_robustness_audits (
  id bigserial primary key,
  family_id text not null,
  challenger_id text not null,
  decision text not null check (decision in ('PASS','WATCH','BLOCK')),
  sample_size integer not null,
  normal_n integer not null,
  shock_n integer not null,
  overall_mean_bps numeric not null,
  normal_mean_bps numeric not null,
  shock_mean_bps numeric,
  shock_profit_share numeric not null,
  dominant_event_type text,
  reason text not null,
  assessed_at timestamptz not null default now()
);

create index if not exists idx_shadow_event_robustness_family_challenger_time
  on veto.shadow_experiment_event_robustness_audits (family_id, challenger_id, assessed_at desc);

create or replace view veto.shadow_experiment_latest_event_robustness as
select distinct on (family_id, challenger_id)
  family_id,
  challenger_id,
  decision,
  sample_size,
  normal_n,
  shock_n,
  overall_mean_bps,
  normal_mean_bps,
  shock_mean_bps,
  shock_profit_share,
  dominant_event_type,
  reason,
  assessed_at
from veto.shadow_experiment_event_robustness_audits
order by family_id, challenger_id, assessed_at desc;
