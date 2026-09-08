create table if not exists public.veto_cross_asset_context_latest (
  symbol text primary key,
  asset_class text not null,
  provider text not null,
  series_id text not null,
  observed_at timestamptz not null,
  ingested_at timestamptz not null default now(),
  value numeric not null,
  unit text not null,
  frequency text not null,
  source_reference text not null,
  metadata jsonb not null default '{}'::jsonb,
  constraint veto_cross_asset_context_asset_class_check
    check (asset_class in ('macro','rates','fx','commodity','index','equity'))
);

alter table public.veto_cross_asset_context_latest enable row level security;

drop policy if exists "public read cross asset context" on public.veto_cross_asset_context_latest;
create policy "public read cross asset context"
on public.veto_cross_asset_context_latest
for select
to anon, authenticated
using (true);

drop policy if exists "runtime write cross asset context" on public.veto_cross_asset_context_latest;
create policy "runtime write cross asset context"
on public.veto_cross_asset_context_latest
for all
to veto_intelligence_runtime, veto_worker
using (true)
with check (true);

grant select on public.veto_cross_asset_context_latest to anon, authenticated;
grant select, insert, update on public.veto_cross_asset_context_latest to veto_intelligence_runtime;
grant select, insert, update, delete on public.veto_cross_asset_context_latest to veto_worker;
grant all privileges on public.veto_cross_asset_context_latest to service_role;
