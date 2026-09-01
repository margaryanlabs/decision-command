-- V194: public VETO LIVE proof ledger.
--
-- This layer records what the canonical VETO Admission Engine actually published.
-- It does not compute or override a trading decision. Public clients have read-only
-- access; only the VETO intelligence runtime may append/update monitoring status.

begin;

create table if not exists public.veto_live_decision_history (
  proof_id uuid primary key default gen_random_uuid(),
  proof_slug text not null unique,
  event_fingerprint text not null unique,
  symbol text not null,
  observed_at timestamptz not null,
  event_kind text not null check (event_kind in ('SNAPSHOT_INITIAL','DECISION_CHANGED','CONFIDENCE_SHIFT','THESIS_UPDATED')),
  decision text not null check (decision in ('ENTER_LONG','ENTER_SHORT','WAIT','VETO')),
  previous_decision text check (previous_decision is null or previous_decision in ('ENTER_LONG','ENTER_SHORT','WAIT','VETO')),
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 100)),
  previous_confidence numeric check (previous_confidence is null or (previous_confidence >= 0 and previous_confidence <= 100)),
  summary_code text not null,
  reason_codes text[] not null default '{}',
  next_trigger text,
  evidence_coverage numeric check (evidence_coverage is null or (evidence_coverage >= 0 and evidence_coverage <= 100)),
  safety_verdict text,
  market_state text,
  factor_impacts jsonb not null default '{}'::jsonb check (jsonb_typeof(factor_impacts)='object'),
  model_context jsonb not null default '{}'::jsonb check (jsonb_typeof(model_context)='object'),
  model_version text,
  source_long_event_ts timestamptz,
  source_short_event_ts timestamptz,
  source_reference text not null,
  grants_decision_authority boolean not null default false check (not grants_decision_authority),
  grants_risk_authority boolean not null default false check (not grants_risk_authority),
  grants_execution_authority boolean not null default false check (not grants_execution_authority),
  created_at timestamptz not null default now()
);

create index if not exists veto_live_decision_history_symbol_time_idx
  on public.veto_live_decision_history(symbol, observed_at desc);
create index if not exists veto_live_decision_history_kind_time_idx
  on public.veto_live_decision_history(event_kind, observed_at desc);

create table if not exists public.veto_live_watch_events (
  watch_event_id uuid primary key default gen_random_uuid(),
  watch_fingerprint text not null unique,
  symbol text not null,
  observed_at timestamptz not null,
  family text not null,
  event_code text not null,
  impact_delta numeric not null,
  current_value numeric,
  proof_slug text references public.veto_live_decision_history(proof_slug) on delete restrict,
  source_reference text not null,
  created_at timestamptz not null default now()
);

create index if not exists veto_live_watch_events_symbol_time_idx
  on public.veto_live_watch_events(symbol, observed_at desc);

create table if not exists public.veto_live_monitoring_status (
  symbol text primary key,
  monitoring_started_at timestamptz not null,
  last_observed_at timestamptz not null,
  last_source_reference text not null,
  evaluations_seen bigint not null default 0 check (evaluations_seen >= 0),
  proof_events_seen bigint not null default 0 check (proof_events_seen >= 0),
  last_decision text check (last_decision is null or last_decision in ('ENTER_LONG','ENTER_SHORT','WAIT','VETO')),
  last_confidence numeric check (last_confidence is null or (last_confidence >= 0 and last_confidence <= 100)),
  last_summary_code text,
  last_reason_codes text[] not null default '{}',
  last_next_trigger text,
  last_factor_impacts jsonb not null default '{}'::jsonb check (jsonb_typeof(last_factor_impacts)='object'),
  last_proof_slug text,
  updated_at timestamptz not null default now()
);

alter table public.veto_live_decision_history enable row level security;
alter table public.veto_live_watch_events enable row level security;
alter table public.veto_live_monitoring_status enable row level security;

revoke all on public.veto_live_decision_history,
              public.veto_live_watch_events,
              public.veto_live_monitoring_status
  from public, anon, authenticated;

grant select on public.veto_live_decision_history,
                public.veto_live_watch_events,
                public.veto_live_monitoring_status
  to anon, authenticated;

drop policy if exists veto_live_decision_history_public_read on public.veto_live_decision_history;
create policy veto_live_decision_history_public_read
  on public.veto_live_decision_history for select to anon, authenticated using (true);

drop policy if exists veto_live_watch_events_public_read on public.veto_live_watch_events;
create policy veto_live_watch_events_public_read
  on public.veto_live_watch_events for select to anon, authenticated using (true);

drop policy if exists veto_live_monitoring_status_public_read on public.veto_live_monitoring_status;
create policy veto_live_monitoring_status_public_read
  on public.veto_live_monitoring_status for select to anon, authenticated using (true);

do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on public.veto_live_decision_history,
                           public.veto_live_watch_events
      to veto_intelligence_runtime;
    grant select,insert,update on public.veto_live_monitoring_status
      to veto_intelligence_runtime;
  end if;
end
$runtime_access$;

comment on table public.veto_live_decision_history is
  'Immutable public proof of canonical VETO Admission decisions. Append-only for the intelligence runtime; no client write authority.';
comment on table public.veto_live_watch_events is
  'Public bounded market-factor changes derived from canonical Admission evidence. These are explanations, not standalone trade signals.';
comment on table public.veto_live_monitoring_status is
  'Public truthful monitoring uptime/evaluation counters and the last canonical comparison state for VETO LIVE.';

commit;
