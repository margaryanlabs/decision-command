-- VETO Charts Community V1. Charts consumer project ONLY.
-- Additive schema; no access to institutional Intelligence, paper or memory tables.
-- Public ideas are research opinions, never proven trades.
begin;

create schema if not exists vc_community_internal;
revoke all on schema vc_community_internal from public, anon, authenticated;

create table if not exists public.vc_community_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'VETO Member' check (char_length(btrim(display_name)) between 2 and 48),
  bio text not null default '' check (char_length(bio) <= 300),
  locale text not null default 'ru' check (locale in ('ru','en')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists vc_community_profiles_name_idx on public.vc_community_profiles(display_name);

create table if not exists public.vc_community_ideas (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9._-]{1,24}$'),
  timeframe text not null check (timeframe in ('15m','1h','4h','1d')),
  direction text not null check (direction in ('long','short','neutral')),
  title text not null check (char_length(btrim(title)) between 6 and 140),
  thesis text not null check (char_length(btrim(thesis)) between 20 and 5000),
  invalidation text not null check (char_length(btrim(invalidation)) between 10 and 2000),
  status text not null default 'published' check (status in ('published','hidden','removed')),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists vc_community_ideas_feed_idx on public.vc_community_ideas(created_at desc,id desc) where status='published';
create index if not exists vc_community_ideas_author_idx on public.vc_community_ideas(author_id,created_at desc);
create index if not exists vc_community_ideas_market_idx on public.vc_community_ideas(symbol,created_at desc) where status='published';

-- Immutable original snapshot: clients have SELECT only, no INSERT/UPDATE/DELETE.
create table if not exists public.vc_community_idea_originals (
  idea_id uuid primary key references public.vc_community_ideas(id) on delete cascade,
  author_id uuid not null,
  title text not null,
  thesis text not null,
  invalidation text not null,
  symbol text not null,
  timeframe text not null,
  direction text not null,
  captured_at timestamptz not null default clock_timestamp()
);

create table if not exists public.vc_community_comments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.vc_community_ideas(id) on delete cascade,
  author_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 3 and 2000),
  status text not null default 'published' check (status in ('published','hidden','removed')),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists vc_community_comments_idea_idx on public.vc_community_comments(idea_id,created_at asc);
create index if not exists vc_community_comments_author_idx on public.vc_community_comments(author_id,created_at desc);

create table if not exists public.vc_community_follows (
  follower_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  following_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id,following_id),
  constraint vc_community_no_self_follow check (follower_id <> following_id)
);
create index if not exists vc_community_follows_following_idx on public.vc_community_follows(following_id);

create table if not exists public.vc_community_bookmarks (
  user_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  idea_id uuid not null references public.vc_community_ideas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,idea_id)
);

create table if not exists public.vc_community_reactions (
  user_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  idea_id uuid not null references public.vc_community_ideas(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id,idea_id)
);

create table if not exists public.vc_community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.vc_community_profiles(user_id) on delete cascade,
  idea_id uuid not null references public.vc_community_ideas(id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 15 and 1000),
  status text not null default 'open' check (status in ('open','reviewed','dismissed')),
  created_at timestamptz not null default clock_timestamp(),
  unique (reporter_id,idea_id)
);
create index if not exists vc_community_reports_pending_idx on public.vc_community_reports(created_at desc) where status='open';

-- Rate limit new content on the server; serialize per author to prevent parallel spam bypass.
create or replace function vc_community_internal.limit_idea_posts()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vcom-idea-'||new.author_id::text,0));
  if (select count(*) from public.vc_community_ideas
      where author_id=new.author_id and created_at > now()-interval '10 minutes') >= 3 then
    raise exception 'COMMUNITY_IDEA_RATE_LIMIT' using errcode='P0001';
  end if;
  if (select count(*) from public.vc_community_ideas
      where author_id=new.author_id and created_at > now()-interval '1 day') >= 20 then
    raise exception 'COMMUNITY_DAILY_IDEA_LIMIT' using errcode='P0001';
  end if;
  return new;
end $$;
create or replace function vc_community_internal.capture_idea_original()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  insert into public.vc_community_idea_originals
    (idea_id,author_id,title,thesis,invalidation,symbol,timeframe,direction)
  values
    (new.id,new.author_id,new.title,new.thesis,new.invalidation,new.symbol,new.timeframe,new.direction);
  return new;
end $$;
create or replace function vc_community_internal.limit_comments()
returns trigger language plpgsql security definer set search_path = pg_catalog
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vcom-comment-'||new.author_id::text,0));
  if (select count(*) from public.vc_community_comments
      where author_id=new.author_id and created_at > now()-interval '5 minutes') >= 8 then
    raise exception 'COMMUNITY_COMMENT_RATE_LIMIT' using errcode='P0001';
  end if;
  if (select count(*) from public.vc_community_comments
      where author_id=new.author_id and created_at > now()-interval '1 day') >= 75 then
    raise exception 'COMMUNITY_DAILY_COMMENT_LIMIT' using errcode='P0001';
  end if;
  return new;
end $$;

create trigger vc_community_ideas_rate_gate before insert on public.vc_community_ideas
  for each row execute function vc_community_internal.limit_idea_posts();
create trigger vc_community_ideas_original after insert on public.vc_community_ideas
  for each row execute function vc_community_internal.capture_idea_original();
create trigger vc_community_comments_rate_gate before insert on public.vc_community_comments
  for each row execute function vc_community_internal.limit_comments();

-- No direct permission to execute internal SECURITY DEFINER helpers.
revoke all on all functions in schema vc_community_internal from public, anon, authenticated;
revoke all on schema vc_community_internal from public, anon, authenticated;

alter table public.vc_community_profiles enable row level security;
alter table public.vc_community_ideas enable row level security;
alter table public.vc_community_idea_originals enable row level security;
alter table public.vc_community_comments enable row level security;
alter table public.vc_community_follows enable row level security;
alter table public.vc_community_bookmarks enable row level security;
alter table public.vc_community_reactions enable row level security;
alter table public.vc_community_reports enable row level security;

-- Precise grants: clients cannot forge timestamps, proof fields, visibility or author IDs via updates.
revoke all on public.vc_community_profiles,public.vc_community_ideas,
  public.vc_community_idea_originals,public.vc_community_comments,
  public.vc_community_follows,public.vc_community_bookmarks,
  public.vc_community_reactions,public.vc_community_reports from anon,authenticated;

grant select on public.vc_community_profiles, public.vc_community_ideas,
  public.vc_community_idea_originals, public.vc_community_comments to anon, authenticated;
grant select on public.vc_community_follows,public.vc_community_bookmarks,
  public.vc_community_reactions, public.vc_community_reports to authenticated;

grant insert(user_id,display_name,bio,locale) on public.vc_community_profiles to authenticated;
grant update(display_name,bio,locale) on public.vc_community_profiles to authenticated;
grant insert(author_id,symbol,timeframe,direction,title,thesis,invalidation)
  on public.vc_community_ideas to authenticated;
grant insert(idea_id,author_id,body) on public.vc_community_comments to authenticated;
grant insert(follower_id,following_id) on public.vc_community_follows to authenticated;
grant insert(user_id,idea_id) on public.vc_community_bookmarks to authenticated;
grant insert(user_id,idea_id) on public.vc_community_reactions to authenticated;
grant insert(reporter_id,idea_id,reason) on public.vc_community_reports to authenticated;

grant delete on public.vc_community_follows,public.vc_community_bookmarks,
  public.vc_community_reactions to authenticated;

create policy vc_community_profiles_public_read on public.vc_community_profiles
  for select to anon, authenticated using (true);
create policy vc_community_profiles_owner_insert on public.vc_community_profiles
  for insert to authenticated with check (user_id=(select auth.uid()));
create policy vc_community_profiles_owner_update on public.vc_community_profiles
  for update to authenticated using (user_id=(select auth.uid()))
  with check (user_id=(select auth.uid()));

create policy vc_community_ideas_public_read on public.vc_community_ideas
  for select to anon,authenticated using (status='published' or author_id=(select auth.uid()));
create policy vc_community_ideas_owner_insert on public.vc_community_ideas
  for insert to authenticated with check (author_id=(select auth.uid()) and status='published');

create policy vc_community_originals_public_read on public.vc_community_idea_originals
  for select to anon, authenticated using (
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id and
      (i.status='published' or i.author_id=(select auth.uid())))
  );

create policy vc_community_comments_public_read on public.vc_community_comments
  for select to anon, authenticated using (
    (status='published' or author_id=(select auth.uid())) and
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id
      and (i.status='published' or i.author_id=(select auth.uid())))
  );
create policy vc_community_comments_owner_insert on public.vc_community_comments
  for insert to authenticated with check (
    author_id=(select auth.uid()) and status='published' and
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id and i.status='published')
  );

create policy vc_community_follows_owner_read on public.vc_community_follows
  for select to authenticated using (follower_id=(select auth.uid()));
create policy vc_community_follows_owner_insert on public.vc_community_follows
  for insert to authenticated with check (follower_id=(select auth.uid()));
create policy vc_community_follows_owner_delete on public.vc_community_follows
  for delete to authenticated using (follower_id=(select auth.uid()));

create policy vc_community_bookmarks_owner_read on public.vc_community_bookmarks
  for select to authenticated using (user_id=(select auth.uid()));
create policy vc_community_bookmarks_owner_insert on public.vc_community_bookmarks
  for insert to authenticated with check (
    user_id=(select auth.uid()) and
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id and i.status='published')
  );
create policy vc_community_bookmarks_owner_delete on public.vc_community_bookmarks
  for delete to authenticated using (user_id=(select auth.uid()));

create policy vc_community_reactions_owner_read on public.vc_community_reactions
  for select to authenticated using (user_id=(select auth.uid()));
create policy vc_community_reactions_owner_insert on public.vc_community_reactions
  for insert to authenticated with check (
    user_id=(select auth.uid()) and
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id and i.status='published')
  );
create policy vc_community_reactions_owner_delete on public.vc_community_reactions
  for delete to authenticated using (user_id=(select auth.uid()));

create policy vc_community_reports_owner_read on public.vc_community_reports
  for select to authenticated using (reporter_id=(select auth.uid()));
create policy vc_community_reports_owner_insert on public.vc_community_reports
  for insert to authenticated with check (
    reporter_id=(select auth.uid()) and status='open' and
    exists(select 1 from public.vc_community_ideas i where i.id=idea_id and i.status='published')
  );
commit;
