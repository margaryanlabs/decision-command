create table public.veto_data_health_latest (
 dataset text not null,
 instrument_id text not null default 'SYSTEM',
 observed_at timestamptz,
 source text not null,
 status text not null check (status in ('LIVE','PENDING','DEGRADED','UNAVAILABLE')),
 detail text,
 stale_after_seconds integer not null check (stale_after_seconds>0),
 updated_at timestamptz not null default now(),
 primary key(dataset,instrument_id)
);
alter table public.veto_data_health_latest enable row level security;
revoke all on public.veto_data_health_latest from public,anon,authenticated;
grant select on public.veto_data_health_latest to anon,authenticated;
create policy read_public_data_health on public.veto_data_health_latest for select to anon,authenticated using(true);
grant select,insert,update on public.veto_data_health_latest to veto_intelligence_runtime;
create policy runtime_data_health on public.veto_data_health_latest for all to veto_intelligence_runtime using(true) with check(true);
comment on table public.veto_data_health_latest is 'Bounded public dataset timestamps from actual persisted writes. The client also expires stale observations and heartbeat snapshots; no credentials or raw errors.';
