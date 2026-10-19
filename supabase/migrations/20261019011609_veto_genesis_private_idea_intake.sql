-- Applied to VETO Supabase production as migration 20261019011609.
-- Additive private collection for opt-in founder ideas, isolated from trading/commerce.
create table if not exists public.veto_genesis_idea_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('missing', 'feature', 'future')),
  problem text not null check (length(btrim(problem)) between 20 and 360),
  suggestion text not null check (length(btrim(suggestion)) between 20 and 600),
  author_alias text not null default 'Anonymous' check (length(btrim(author_alias)) between 1 and 60),
  status text not null default 'received' check (status in ('received', 'reviewing', 'investigating', 'planned', 'shipped', 'declined')),
  created_at timestamptz not null default now(),
  status_updated_at timestamptz not null default now()
);

alter table public.veto_genesis_idea_submissions enable row level security;

revoke all on table public.veto_genesis_idea_submissions from public, anon, authenticated;
grant select (id, user_id, kind, problem, suggestion, author_alias, status, created_at, status_updated_at)
  on public.veto_genesis_idea_submissions to authenticated;
grant insert (user_id, kind, problem, suggestion, author_alias)
  on public.veto_genesis_idea_submissions to authenticated;

create policy "genesis_idea_author_can_read"
  on public.veto_genesis_idea_submissions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "genesis_idea_author_can_submit"
  on public.veto_genesis_idea_submissions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'received');

-- One proposal per user per UTC calendar day. created_at has no client INSERT privilege.
create unique index if not exists veto_genesis_idea_user_day_uq
  on public.veto_genesis_idea_submissions (user_id, date_trunc('day', created_at at time zone 'UTC'));

create index if not exists veto_genesis_idea_review_order
  on public.veto_genesis_idea_submissions (status, created_at desc);

comment on table public.veto_genesis_idea_submissions is
  'Private opt-in Genesis idea submissions; not public posts, endorsements or paid memberships.';
