create table if not exists veto.shadow_experiment_assignments (
  id uuid primary key default gen_random_uuid(),
  family_id text not null,
  episode_id text not null,
  context_key text not null,
  assignment text not null check (assignment in ('INCUMBENT_ONLY','PAIRED','CLOSED')),
  challenger_id text,
  assignment_reason text not null,
  created_at timestamptz not null default now(),
  unique (family_id, episode_id, context_key)
);

create index if not exists shadow_experiment_assignments_family_idx
  on veto.shadow_experiment_assignments (family_id, created_at desc);

create or replace view veto.shadow_experiment_assignment_balance as
select
  family_id,
  context_key,
  count(*) as episodes,
  count(*) filter (where assignment = 'PAIRED') as paired_episodes,
  count(*) filter (where assignment = 'INCUMBENT_ONLY') as control_episodes,
  case when count(*) > 0
       then count(*) filter (where assignment = 'PAIRED')::numeric / count(*)::numeric
       else 0 end as paired_rate,
  max(created_at) as updated_at
from veto.shadow_experiment_assignments
group by family_id, context_key;
