-- Personal chart observations. This table does not feed execution, Paper, or V176.
create table public.vc_cockpit_observations (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  market text not null check (market ~ '^[A-Za-z0-9@._:/-]{1,80}$'),
  timeframe text not null check (timeframe in ('5m','15m','1h','4h','1d')),
  origin_ms bigint not null check (origin_ms between 1 and 253402300799998),
  direction text not null check (direction in ('ABOVE','BELOW')),
  snapshot jsonb not null check (
    jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 65536
    and snapshot->>'version' is not distinct from '1'
    and snapshot->>'symbol' is not distinct from market
    and snapshot->>'interval' is not distinct from timeframe
    and snapshot->>'origin' is not distinct from origin_ms::text
    and snapshot#>>'{scenario,direction}' is not distinct from direction
  ),
  saved_at timestamptz not null default statement_timestamp(),
  unique (owner_user_id, market, timeframe, origin_ms, direction),
  check ((origin_ms + 1) % (case timeframe when '5m' then 300000 when '15m' then 900000
    when '1h' then 3600000 when '4h' then 14400000 when '1d' then 86400000 end) = 0)
);
alter table public.vc_cockpit_observations enable row level security;
revoke all on public.vc_cockpit_observations from public, anon, authenticated, service_role;
grant select, delete on public.vc_cockpit_observations to authenticated;
grant insert (owner_user_id, market, timeframe, origin_ms, direction, snapshot) on public.vc_cockpit_observations to authenticated;
create policy cockpit_owner_can_read on public.vc_cockpit_observations for select to authenticated
  using (owner_user_id = (select auth.uid()));
create policy cockpit_owner_can_save on public.vc_cockpit_observations for insert to authenticated
  with check (owner_user_id = (select auth.uid()) and origin_ms < extract(epoch from statement_timestamp()) * 1000);
create policy cockpit_owner_can_delete on public.vc_cockpit_observations for delete to authenticated
  using (owner_user_id = (select auth.uid()));
