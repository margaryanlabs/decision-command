-- VETO Charts / LABS2 only. Apply after owner-isolation QA on a Charts staging project.
create table public.vc_chart_drawing_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  drawings jsonb not null check (
    case when jsonb_typeof(drawings) = 'array'
      then jsonb_array_length(drawings) between 1 and 1500 and octet_length(drawings::text) <= 1000000
      else false end
  ),
  revision uuid not null default gen_random_uuid()
);

alter table public.vc_chart_drawing_backups enable row level security;
revoke all on table public.vc_chart_drawing_backups from public, anon, authenticated;
grant select, insert, delete on table public.vc_chart_drawing_backups to authenticated;
grant update (drawings, revision) on table public.vc_chart_drawing_backups to authenticated;

create policy "chart drawing backup owner read" on public.vc_chart_drawing_backups
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "chart drawing backup owner insert" on public.vc_chart_drawing_backups
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "chart drawing backup owner update" on public.vc_chart_drawing_backups
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "chart drawing backup owner delete" on public.vc_chart_drawing_backups
  for delete to authenticated using ((select auth.uid()) = user_id);
