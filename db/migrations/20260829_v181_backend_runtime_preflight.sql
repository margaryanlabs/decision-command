-- V181: append-only backend runtime preflight evidence.
--
-- READY means dependency/governance eligibility only. It never grants execution
-- authority, clears kill switches, arms live sessions or submits exchange orders.

begin;

create table if not exists veto.backend_runtime_preflight_assessments (
  assessment_id uuid primary key default gen_random_uuid(),
  requested_mode text not null check(requested_mode in (
    'SIGNAL_ONLY','ALGORITHMIC_PAPER','EXECUTION_AGENT','GUARDED_LIVE'
  )),
  state text not null check(state in ('READY','READY_REDUCED','BLOCKED')),
  eligible boolean not null default false,
  blockers text[] not null default '{}',
  warnings text[] not null default '{}',
  evidence jsonb not null default '{}'::jsonb,
  grants_execution_authority boolean not null default false
    check(not grants_execution_authority),
  methodology_version text not null default 'backend-runtime-preflight-v1',
  assessed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists backend_runtime_preflight_time_idx
  on veto.backend_runtime_preflight_assessments(assessed_at desc);
create index if not exists backend_runtime_preflight_mode_time_idx
  on veto.backend_runtime_preflight_assessments(requested_mode,assessed_at desc);
create index if not exists backend_runtime_preflight_blocked_idx
  on veto.backend_runtime_preflight_assessments(assessed_at desc)
  where state='BLOCKED';

alter table veto.backend_runtime_preflight_assessments enable row level security;
revoke all on veto.backend_runtime_preflight_assessments from public,anon,authenticated;

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on veto.backend_runtime_preflight_assessments
      to veto_intelligence_runtime;
    drop policy if exists runtime_read_insert on veto.backend_runtime_preflight_assessments;
    create policy runtime_read_insert on veto.backend_runtime_preflight_assessments
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_access$;

comment on table veto.backend_runtime_preflight_assessments is
  'Append-only VETO backend runtime eligibility evidence. READY is not money authority.';
comment on column veto.backend_runtime_preflight_assessments.grants_execution_authority is
  'Hard false invariant: preflight evidence cannot authorize exchange execution.';

commit;
