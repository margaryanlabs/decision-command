-- VETO Charts Community: immutable research taxonomy for real public ideas.
-- Consumer Charts Supabase only; no institutional Intelligence, Paper or Memory edits.
begin;

alter table public.vc_community_ideas
  add column if not exists research_tags text[] not null default '{}'::text[];
alter table public.vc_community_idea_originals
  add column if not exists research_tags text[] not null default '{}'::text[];

alter table public.vc_community_ideas
  add constraint vc_community_ideas_research_tags_valid
  check (
    cardinality(research_tags) <= 3
    and research_tags <@ array[
      'structure','breakout','liquidity','risk','macro','validation'
    ]::text[]
  );
alter table public.vc_community_idea_originals
  add constraint vc_community_idea_originals_research_tags_valid
  check (
    cardinality(research_tags) <= 3
    and research_tags <@ array[
      'structure','breakout','liquidity','risk','macro','validation'
    ]::text[]
  );

create index if not exists vc_community_ideas_research_tags_idx
  on public.vc_community_ideas using gin(research_tags)
  where status='published';

-- One additional author-controlled INSERT column. Publication remains immutable;
-- existing RLS and narrow grants continue to govern title, owner and timestamp.
grant insert(research_tags) on public.vc_community_ideas to authenticated;

-- The original snapshot must include exactly the user's published tags.
create or replace function vc_community_internal.capture_idea_original()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $$
begin
  insert into public.vc_community_idea_originals
    (idea_id,author_id,title,thesis,invalidation,symbol,timeframe,direction,research_tags)
  values
    (new.id,new.author_id,new.title,new.thesis,new.invalidation,
     new.symbol,new.timeframe,new.direction,new.research_tags);
  return new;
end $$;
revoke all on function vc_community_internal.capture_idea_original() from public,anon,authenticated;
commit;
