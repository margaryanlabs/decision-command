-- VETO Charts V76 / LABS2 only: one opt-in chart preset per email user.
-- Does NOT store trade instructions, manual drawings, order history or app secrets.
create table if not exists public.vc_chart_presets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  symbol text not null check (
    (symbol ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}$'
      or symbol ~ '^@[0-9]{1,6}$'
      or symbol = 'PURR/USDC')
    and position('..' in symbol)=0 and position('::' in symbol)=0
  ),
  interval text not null check (interval in ('5m','15m','1h','4h','1d')),
  theme text not null check (theme in ('dark','light')),
  mode text not null check (mode in ('clean','intelligence','scenarios','forensic')),
  layers text[] not null default array[]::text[] check (
    cardinality(layers) <= 6
    and layers <@ array['levels','ema','fibonacci','pivots','trendlines','structure']::text[]
  ),
  updated_at timestamptz not null default now()
);
alter table public.vc_chart_presets enable row level security;
revoke all on table public.vc_chart_presets from public, anon, authenticated;
grant select,insert,update,delete on table public.vc_chart_presets to authenticated;
create policy "vc chart preset owner select" on public.vc_chart_presets
  for select to authenticated using ((select auth.uid())=user_id);
create policy "vc chart preset owner insert" on public.vc_chart_presets
  for insert to authenticated with check ((select auth.uid())=user_id);
create policy "vc chart preset owner update" on public.vc_chart_presets
  for update to authenticated
  using ((select auth.uid())=user_id)
  with check ((select auth.uid())=user_id);
create policy "vc chart preset owner delete" on public.vc_chart_presets
  for delete to authenticated using ((select auth.uid())=user_id);
