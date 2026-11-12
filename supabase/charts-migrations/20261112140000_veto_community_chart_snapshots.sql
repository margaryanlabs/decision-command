-- Consumer Charts only: one immutable user-submitted chart image per public idea.
-- Images are NOT server-certified price evidence; provenance is client-declared.
begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('vc-community-charts','vc-community-charts',false,2097152,array['image/webp']::text[])
on conflict (id) do nothing;

create table if not exists public.vc_community_idea_snapshots (
  idea_id uuid primary key references public.vc_community_ideas(id) on delete cascade,
  storage_path text not null unique,
  source_type text not null check(source_type in ('charts_capture','local_image')),
  captured_at timestamptz not null,
  observed_close_at timestamptz,
  chart_symbol text not null check(char_length(chart_symbol) between 1 and 24),
  chart_timeframe text not null check(chart_timeframe in ('15m','1h','4h','1d','5m')),
  width integer not null check(width between 200 and 2200),
  height integer not null check(height between 150 and 1800),
  byte_size integer not null check(byte_size between 256 and 2097152),
  created_at timestamptz not null default clock_timestamp(),
  constraint vc_community_snapshots_path_is_idea
    check(storage_path=idea_id::text||'/chart.webp')
);
create index if not exists vc_community_snapshots_recent_idx
  on public.vc_community_idea_snapshots(created_at desc);
alter table public.vc_community_idea_snapshots enable row level security;
revoke all on public.vc_community_idea_snapshots from anon,authenticated;
grant select on public.vc_community_idea_snapshots to anon,authenticated;
grant insert(idea_id,storage_path,source_type,captured_at,observed_close_at,
  chart_symbol,chart_timeframe,width,height,byte_size)
  on public.vc_community_idea_snapshots to authenticated;

create policy vc_community_snapshot_public_or_owner_read
  on public.vc_community_idea_snapshots for select to anon,authenticated
  using(exists (
    select 1 from public.vc_community_ideas i
    where i.id=idea_id and
      (i.status='published' or i.author_id=(select auth.uid()))
  ));
create policy vc_community_snapshot_owner_create
  on public.vc_community_idea_snapshots for insert to authenticated
  with check(
    exists(select 1 from public.vc_community_ideas i
      where i.id=idea_id and i.author_id=(select auth.uid())
        and i.status='published' and i.symbol=chart_symbol)
    and captured_at<=now()+interval '2 minutes'
    and captured_at>=now()-interval '24 hours'
    and (observed_close_at is null or observed_close_at<=captured_at)
  );

-- Private bucket objects only: owner can upload the exact chart.webp path
-- once. No client UPDATE/DELETE policy, so original evidence cannot be swapped.
create policy vc_community_chart_storage_owner_upload
  on storage.objects for insert to authenticated
  with check (
    bucket_id='vc-community-charts'
    and exists(select 1 from public.vc_community_ideas i
      where i.id::text=split_part(name,'/',1)
        and name=i.id::text||'/chart.webp'
        and i.author_id=(select auth.uid()) and i.status='published')
  );
-- Public feed may request short-lived signed URLs only for published ideas.
-- The same policy permits the owner to retrieve a snapshot of a hidden post.
create policy vc_community_chart_storage_public_view
  on storage.objects for select to anon,authenticated
  using (
    bucket_id='vc-community-charts'
    and (
      exists (
        select 1 from public.vc_community_idea_snapshots s
        join public.vc_community_ideas i on i.id=s.idea_id
        where s.storage_path=name and i.status='published'
      )
      or exists (
        select 1 from public.vc_community_ideas i
        where name=i.id::text||'/chart.webp'
          and i.author_id=(select auth.uid())
      )
    )
  );
-- Permit only cleanup of an unlinked upload. Once a snapshot row exists,
-- even its author cannot replace or delete the original storage object.
create policy vc_community_chart_storage_cleanup_unlinked
  on storage.objects for delete to authenticated
  using(
    bucket_id='vc-community-charts'
    and exists(select 1 from public.vc_community_ideas i
      where name=i.id::text||'/chart.webp' and i.author_id=(select auth.uid()))
    and not exists(select 1 from public.vc_community_idea_snapshots s
      where s.storage_path=name)
  );
commit;
