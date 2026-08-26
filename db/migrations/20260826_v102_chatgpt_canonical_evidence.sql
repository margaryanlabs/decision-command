-- V102: durable evidence needed to reconstruct canonical VETO pre-trade decisions
-- for ChatGPT without asking the language model to infer missing market state.
--
-- This table intentionally contains market-level derived evidence only. Private
-- account, portfolio, credential and execution-account state must never be
-- written here.

begin;

create schema if not exists veto;

create table if not exists veto.pretrade_evidence_snapshots (
  snapshot_id uuid primary key default gen_random_uuid(),
  symbol text not null,
  instrument_id text not null,
  observed_at timestamptz not null,
  expires_at timestamptz not null,
  admission_context jsonb not null,
  feature_values jsonb not null,
  feature_versions jsonb not null default '{}'::jsonb,
  feature_quality jsonb not null default '{}'::jsonb,
  lineage jsonb not null default '{}'::jsonb,
  regime_primary text not null,
  regime_probabilities jsonb not null,
  regime_evidence jsonb not null default '{}'::jsonb,
  regime_confidence numeric not null check (regime_confidence between 0 and 100),
  sample_size integer not null default 0 check (sample_size >= 0),
  required_sample integer not null default 1 check (required_sample > 0),
  model_agreement numeric not null default 0 check (model_agreement between 0 and 100),
  source_feature_snapshot text not null,
  model_version text not null,
  calculation_version text not null,
  public_scope boolean not null default true,
  created_at timestamptz not null default now(),
  constraint pretrade_evidence_expiry_check check (expires_at > observed_at),
  unique(symbol, observed_at, model_version)
);

create index if not exists pretrade_evidence_lookup_idx
  on veto.pretrade_evidence_snapshots(symbol, observed_at desc);

create index if not exists pretrade_evidence_instrument_lookup_idx
  on veto.pretrade_evidence_snapshots(instrument_id, observed_at desc);

alter table veto.pretrade_evidence_snapshots enable row level security;
revoke all on schema veto from public;
revoke all on veto.pretrade_evidence_snapshots from public;

do $$
begin
  if exists(select 1 from pg_roles where rolname='anon') then
    execute 'revoke all on veto.pretrade_evidence_snapshots from anon';
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    execute 'revoke all on veto.pretrade_evidence_snapshots from authenticated';
  end if;
  if exists(select 1 from pg_roles where rolname='veto_runtime') then
    execute 'grant usage on schema veto to veto_runtime';
    execute 'grant select, insert on veto.pretrade_evidence_snapshots to veto_runtime';
    if not exists (
      select 1 from pg_policies
      where schemaname='veto'
        and tablename='pretrade_evidence_snapshots'
        and policyname='veto_runtime_pretrade_evidence_policy'
    ) then
      execute 'create policy veto_runtime_pretrade_evidence_policy on veto.pretrade_evidence_snapshots for all to veto_runtime using (true) with check (true)';
    end if;
  end if;
end $$;

comment on table veto.pretrade_evidence_snapshots is
  'Market-level canonical pretrade evidence snapshots. Never stores private portfolio/account credentials or write-capable execution state.';

commit;
