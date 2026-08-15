create table if not exists veto.shadow_experiment_families (
  id uuid primary key default gen_random_uuid(),
  exchange text not null,
  symbol text not null,
  strategy_mode text not null,
  regime text not null,
  incumbent_policy_id text not null,
  status text not null default 'ACTIVE',
  max_total_challenger_allocation numeric not null default 0.20,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists veto.shadow_experiment_decisions (
  id bigserial primary key,
  family_id uuid not null references veto.shadow_experiment_families(id) on delete cascade,
  challenger_id text,
  action text not null,
  challenger_allocation numeric not null,
  incumbent_allocation numeric not null,
  reason text not null,
  family_size integer not null,
  posterior_superiority numeric,
  posterior_material_gain numeric,
  mean_gain_bps numeric,
  paired_samples integer,
  decided_at timestamptz not null default now()
);

create index if not exists shadow_experiment_decisions_family_time_idx
  on veto.shadow_experiment_decisions(family_id, decided_at desc);

create or replace view veto.shadow_experiment_latest_decision as
select distinct on (family_id)
  family_id,
  challenger_id,
  action,
  challenger_allocation,
  incumbent_allocation,
  reason,
  family_size,
  posterior_superiority,
  posterior_material_gain,
  mean_gain_bps,
  paired_samples,
  decided_at
from veto.shadow_experiment_decisions
order by family_id, decided_at desc;
