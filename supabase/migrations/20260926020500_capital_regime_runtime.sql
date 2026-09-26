-- Capital-regime runtime support: durable macro history plus a compact latest projection.
-- Additive only; no existing data is rewritten or deleted.

create table if not exists veto.cross_asset_context_history (
  symbol text not null,
  asset_class text not null,
  provider text not null,
  series_id text not null,
  observed_at timestamptz not null,
  ingested_at timestamptz not null default now(),
  value numeric not null,
  unit text not null,
  frequency text not null,
  source_reference text,
  metadata jsonb not null default '{}'::jsonb,
  primary key(symbol, observed_at)
);

create index if not exists cross_asset_context_history_series_idx
  on veto.cross_asset_context_history(series_id, observed_at desc);

alter table veto.cross_asset_context_history enable row level security;
revoke all on veto.cross_asset_context_history from public, anon, authenticated;

do $runtime_history_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select, insert, update on veto.cross_asset_context_history
      to veto_intelligence_runtime;
    drop policy if exists runtime_all on veto.cross_asset_context_history;
    create policy runtime_all on veto.cross_asset_context_history
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_history_grant$;

create table if not exists public.veto_capital_regime_latest (
  singleton boolean primary key default true check(singleton),
  observed_at timestamptz not null,
  primary_regime text not null,
  probabilities jsonb not null,
  evidence jsonb not null,
  confidence numeric not null,
  source_snapshot_ids text[] not null,
  model_version text not null,
  updated_at timestamptz not null default now()
);

alter table public.veto_capital_regime_latest enable row level security;
revoke all on public.veto_capital_regime_latest from public, anon, authenticated;
grant select on public.veto_capital_regime_latest to anon, authenticated;

drop policy if exists capital_regime_latest_read
  on public.veto_capital_regime_latest;
create policy capital_regime_latest_read
  on public.veto_capital_regime_latest
  for select to anon, authenticated using (true);

do $runtime_capital_grant$
begin
  if exists (select 1 from pg_roles where rolname='veto_intelligence_runtime') then
    grant select, insert, update on public.veto_capital_regime_latest
      to veto_intelligence_runtime;
    drop policy if exists runtime_all on public.veto_capital_regime_latest;
    create policy runtime_all on public.veto_capital_regime_latest
      for all to veto_intelligence_runtime using (true) with check (true);
  end if;
end
$runtime_capital_grant$;
