-- V179: append-only evidence for bot-mode promotion decisions.
--
-- Promotion assessments are advisory governance evidence only. They do not mutate
-- bot_control_state, arm live sessions, disable kill switches or enable adapters.

begin;

create table if not exists veto.bot_promotion_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  from_mode text not null check(from_mode in ('SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE')),
  requested_mode text not null check(requested_mode in ('SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE')),
  allowed boolean not null,
  blockers text[] not null default '{}',
  distinct_approver_count integer not null default 0 check(distinct_approver_count >= 0),
  approver_actor_ids text[] not null default '{}',
  evidence jsonb not null,
  policy_snapshot jsonb not null,
  grants_execution_authority boolean not null default false check(not grants_execution_authority),
  methodology_version text not null default 'promotion-authority-v2-current-bot-modes',
  assessed_at timestamptz not null default now(),
  assessed_by text not null default 'runtime'
);

create index if not exists bot_promotion_assessments_time_idx
  on veto.bot_promotion_assessments(assessed_at desc);
create index if not exists bot_promotion_assessments_modes_idx
  on veto.bot_promotion_assessments(from_mode,requested_mode,assessed_at desc);

alter table veto.bot_promotion_assessments enable row level security;
revoke all on veto.bot_promotion_assessments from anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.bot_promotion_assessments to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.bot_promotion_assessments;
    create policy runtime_all on veto.bot_promotion_assessments
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.bot_promotion_assessments is
  'Immutable governance evidence for mode-promotion eligibility. An allowed row is not execution authority and never mutates Bot Control.';
comment on column veto.bot_promotion_assessments.grants_execution_authority is
  'Hard invariant: promotion evidence itself never grants money authority.';

commit;
