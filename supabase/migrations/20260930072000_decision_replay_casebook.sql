-- User-scoped Decision Replay Casebook.
-- Stores presentation/evidence snapshots for later review only.
-- It grants no decision, capital, execution, model-promotion or proof authority.

create table if not exists veto.replay_cases (
  replay_case_id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Z0-9._-]{1,24}$'),
  event_title text not null check (char_length(event_title) between 1 and 240),
  event_at timestamptz not null,
  before_snapshot jsonb,
  after_snapshot jsonb not null,
  changed_layers text[] not null default '{}',
  source_class text not null default 'CLIENT_OBSERVED_REPLAY'
    check (source_class = 'CLIENT_OBSERVED_REPLAY'),
  grants_execution_authority boolean not null default false
    check (grants_execution_authority = false),
  eligible_for_proof_edge boolean not null default false
    check (eligible_for_proof_edge = false),
  created_at timestamptz not null default now(),
  constraint replay_case_before_object check (
    before_snapshot is null or jsonb_typeof(before_snapshot) = 'object'
  ),
  constraint replay_case_after_object check (
    jsonb_typeof(after_snapshot) = 'object'
  )
);

create index if not exists replay_cases_owner_created_idx
  on veto.replay_cases(owner_user_id, created_at desc);
create index if not exists replay_cases_owner_symbol_idx
  on veto.replay_cases(owner_user_id, symbol, event_at desc);

alter table veto.replay_cases enable row level security;

drop policy if exists replay_cases_select_own on veto.replay_cases;
create policy replay_cases_select_own
  on veto.replay_cases for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = owner_user_id);

drop policy if exists replay_cases_insert_own on veto.replay_cases;
create policy replay_cases_insert_own
  on veto.replay_cases for insert
  to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = owner_user_id);

drop policy if exists replay_cases_delete_own on veto.replay_cases;
create policy replay_cases_delete_own
  on veto.replay_cases for delete
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = owner_user_id);

revoke all on veto.replay_cases from public, anon;
grant usage on schema veto to authenticated;
grant select, insert, delete on veto.replay_cases to authenticated;

create or replace function public.veto_list_replay_cases(p_limit integer default 50)
returns table (
  replay_case_id uuid,
  symbol text,
  event_title text,
  event_at timestamptz,
  before_snapshot jsonb,
  after_snapshot jsonb,
  changed_layers text[],
  created_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    r.replay_case_id,
    r.symbol,
    r.event_title,
    r.event_at,
    r.before_snapshot,
    r.after_snapshot,
    r.changed_layers,
    r.created_at
  from veto.replay_cases r
  where r.owner_user_id = (select auth.uid())
  order by r.created_at desc
  limit greatest(1, least(coalesce(p_limit, 50), 100));
$$;

create or replace function public.veto_save_replay_case(
  p_symbol text,
  p_event_title text,
  p_event_at timestamptz,
  p_before_snapshot jsonb,
  p_after_snapshot jsonb,
  p_changed_layers text[] default '{}'
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_symbol text := upper(trim(coalesce(p_symbol, '')));
  v_title text := trim(coalesce(p_event_title, ''));
begin
  if v_user_id is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  if v_symbol !~ '^[A-Z0-9._-]{1,24}$' then
    raise exception 'INVALID_SYMBOL';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 240 then
    raise exception 'INVALID_EVENT_TITLE';
  end if;
  if p_event_at is null then
    raise exception 'EVENT_TIME_REQUIRED';
  end if;
  if p_before_snapshot is not null and jsonb_typeof(p_before_snapshot) <> 'object' then
    raise exception 'INVALID_BEFORE_SNAPSHOT';
  end if;
  if p_after_snapshot is null or jsonb_typeof(p_after_snapshot) <> 'object' then
    raise exception 'INVALID_AFTER_SNAPSHOT';
  end if;
  if octet_length(coalesce(p_before_snapshot::text, '')) > 65536
     or octet_length(p_after_snapshot::text) > 65536 then
    raise exception 'REPLAY_SNAPSHOT_TOO_LARGE';
  end if;
  if coalesce(cardinality(p_changed_layers), 0) > 16 then
    raise exception 'TOO_MANY_CHANGED_LAYERS';
  end if;

  insert into veto.replay_cases(
    owner_user_id,
    symbol,
    event_title,
    event_at,
    before_snapshot,
    after_snapshot,
    changed_layers
  ) values (
    v_user_id,
    v_symbol,
    v_title,
    p_event_at,
    p_before_snapshot,
    p_after_snapshot,
    coalesce(p_changed_layers, '{}')
  )
  returning replay_case_id into v_id;

  return v_id;
end;
$$;

create or replace function public.veto_delete_replay_case(p_replay_case_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_deleted integer;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;

  delete from veto.replay_cases
   where replay_case_id = p_replay_case_id
     and owner_user_id = (select auth.uid());

  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

revoke all on function public.veto_list_replay_cases(integer) from public, anon;
revoke all on function public.veto_save_replay_case(text,text,timestamptz,jsonb,jsonb,text[]) from public, anon;
revoke all on function public.veto_delete_replay_case(uuid) from public, anon;
grant execute on function public.veto_list_replay_cases(integer) to authenticated;
grant execute on function public.veto_save_replay_case(text,text,timestamptz,jsonb,jsonb,text[]) to authenticated;
grant execute on function public.veto_delete_replay_case(uuid) to authenticated;

comment on table veto.replay_cases is
  'User-scoped saved Decision Replay evidence snapshots. Presentation/audit memory only; never grants trading or proof authority.';
