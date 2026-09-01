-- V201: public, descriptive VETO historical-memory read model.
--
-- This table may contain only PUBLIC_MARKET / VETO_DERIVED decision history that has
-- passed minimum-sample, period-diversity, point-in-time and lineage gates. It does
-- not expose user-private decisions or grant decision, risk or execution authority.

begin;

create table if not exists public.veto_decision_memory (
  memory_id uuid primary key default gen_random_uuid(),
  memory_fingerprint text not null unique,
  decision_id uuid not null,
  symbol text not null,
  observed_at timestamptz not null,
  valid_until timestamptz not null check (valid_until > observed_at),
  decision text not null check (decision in ('ENTER','WAIT','REDUCE','EXIT','VETO')),
  direction text not null check (direction in ('LONG','SHORT')),
  trade_horizon text not null,
  outcome_horizon text not null check (outcome_horizon in ('5m','15m','1h','4h','24h')),
  sample_size integer not null check (sample_size >= 30),
  positive_outcome_share numeric not null check (positive_outcome_share between 0 and 100),
  negative_outcome_share numeric not null check (negative_outcome_share between 0 and 100),
  check (positive_outcome_share + negative_outcome_share <= 100),
  median_outcome_bps numeric not null,
  median_mfe_bps numeric not null check (median_mfe_bps >= 0),
  median_mae_bps numeric not null check (median_mae_bps >= 0),
  expected_outcome_bps numeric,
  average_similarity numeric not null check (average_similarity between 0 and 1),
  confidence text not null check (confidence in ('MODERATE','HIGH')),
  data_periods text[] not null check (cardinality(data_periods) >= 2),
  analogues jsonb not null check (
    jsonb_typeof(analogues) = 'array'
    and jsonb_array_length(analogues) between 3 and 5
  ),
  similarity_methodology_version text not null
    check (similarity_methodology_version = 'regime-similarity-v2'),
  methodology_version text not null
    check (methodology_version = 'veto-decision-memory-v1'),
  semantic_scope text not null default 'DESCRIPTIVE_ONLY' check (semantic_scope = 'DESCRIPTIVE_ONLY'),
  source_reference text not null,
  grants_decision_authority boolean not null default false check (not grants_decision_authority),
  grants_risk_authority boolean not null default false check (not grants_risk_authority),
  grants_execution_authority boolean not null default false check (not grants_execution_authority),
  created_at timestamptz not null default now()
);

create index if not exists veto_decision_memory_symbol_time_idx
  on public.veto_decision_memory(symbol, observed_at desc);
create index if not exists veto_decision_memory_decision_idx
  on public.veto_decision_memory(decision_id, methodology_version);

alter table public.veto_decision_memory enable row level security;

revoke all on public.veto_decision_memory from public, anon, authenticated;
grant select on public.veto_decision_memory to anon, authenticated;

drop policy if exists veto_decision_memory_public_read on public.veto_decision_memory;
create policy veto_decision_memory_public_read
  on public.veto_decision_memory for select to anon, authenticated
  using (valid_until > now());

drop policy if exists veto_decision_memory_runtime_insert on public.veto_decision_memory;
do $runtime_access$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select,insert on public.veto_decision_memory to veto_intelligence_runtime;
    execute 'create policy veto_decision_memory_runtime_insert on public.veto_decision_memory for insert to veto_intelligence_runtime with check (semantic_scope = ''DESCRIPTIVE_ONLY'' and grants_decision_authority = false and grants_risk_authority = false and grants_execution_authority = false)';
  end if;
end
$runtime_access$;

comment on table public.veto_decision_memory is
  'Descriptive historical analogues for public/VETO-derived decisions after point-in-time, sample, period-diversity and lineage gates. Never a probability of profit or execution authority.';
comment on column public.veto_decision_memory.positive_outcome_share is
  'Observed share of strictly positive signed outcomes in the gated comparison sample. Descriptive frequency only; not a forecast or probability of profit.';
comment on column public.veto_decision_memory.negative_outcome_share is
  'Observed share of strictly negative signed outcomes in the gated comparison sample. Descriptive frequency only; zero outcomes are neither positive nor negative.';
comment on column public.veto_decision_memory.expected_outcome_bps is
  'Similarity-weighted mean signed outcome in basis points. Descriptive historical statistic only; not a forecast.';
comment on column public.veto_decision_memory.analogues is
  'Three to five top-ranked comparable historical states with outcome methodology and opaque lineage fingerprints. Raw internal lineage is never exposed through this public table.';
comment on column public.veto_decision_memory.valid_until is
  'The source decision expiry. Public RLS and clients suppress this memory snapshot after this timestamp.';
comment on column public.veto_decision_memory.trade_horizon is
  'The semantic horizon of the source TradeProposal.';
comment on column public.veto_decision_memory.outcome_horizon is
  'The explicit measured outcome horizon selected for historical comparison.';

commit;
