-- VETO Charts support only. Apply in Charts QA before any release.
begin;

create table public.vc_support_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.vc_support_requests (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('account', 'billing', 'charts', 'bots', 'feedback')),
  subject text not null check (char_length(btrim(subject)) between 5 and 120),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vc_support_messages (
  id uuid primary key,
  request_id uuid not null references public.vc_support_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  author text not null check (author in ('customer', 'support')),
  body text not null check (char_length(btrim(body)) between 3 and 4000),
  created_at timestamptz not null default now()
);

create index vc_support_requests_owner_order on public.vc_support_requests (owner_id, updated_at desc, id);
create index vc_support_requests_queue_order on public.vc_support_requests (status, updated_at desc, id);
create index vc_support_messages_thread_order on public.vc_support_messages (request_id, created_at, id);

alter table public.vc_support_operators enable row level security;
alter table public.vc_support_requests enable row level security;
alter table public.vc_support_messages enable row level security;

revoke all on public.vc_support_operators, public.vc_support_requests, public.vc_support_messages from public, anon, authenticated;
grant select (user_id) on public.vc_support_operators to authenticated;
grant select (id, owner_id, category, subject, status, created_at, updated_at) on public.vc_support_requests to authenticated;
grant select (id, request_id, author, body, created_at) on public.vc_support_messages to authenticated;
grant select, insert, delete on public.vc_support_operators to service_role;

create policy vc_support_operator_self on public.vc_support_operators for select to authenticated
  using (user_id = (select auth.uid()));
create policy vc_support_request_read on public.vc_support_requests for select to authenticated
  using (
    owner_id = (select auth.uid())
    or exists (select 1 from public.vc_support_operators where user_id = (select auth.uid()))
  );
create policy vc_support_message_read on public.vc_support_messages for select to authenticated
  using (exists (select 1 from public.vc_support_requests as r where r.id = request_id));

create function public.vc_support_open(request_id uuid, category_key text, subject_text text, message_text text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  existing_owner uuid;
begin
  if actor is null or request_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text, 85220));
  select owner_id into existing_owner from public.vc_support_requests where id = request_id;
  if found then
    if existing_owner = actor then return request_id; end if;
    raise exception 'REQUEST_UNAVAILABLE' using errcode = '42501';
  end if;
  if (select count(*) from public.vc_support_requests where owner_id = actor and created_at > now() - interval '1 hour') >= 6 then
    raise exception 'SUPPORT_RATE_LIMIT' using errcode = 'P0001';
  end if;
  insert into public.vc_support_requests (id, owner_id, category, subject)
    values (request_id, actor, category_key, btrim(subject_text));
  insert into public.vc_support_messages (id, request_id, actor_id, author, body)
    values (request_id, request_id, actor, 'customer', btrim(message_text));
  return request_id;
end;
$$;

create function public.vc_support_reply(thread_id uuid, message_id uuid, message_text text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  request public.vc_support_requests%rowtype;
  responder text;
  previous public.vc_support_messages%rowtype;
begin
  if actor is null or message_id is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;
  select * into request from public.vc_support_requests where id = thread_id for update;
  if not found then raise exception 'REQUEST_UNAVAILABLE' using errcode = '42501'; end if;
  if request.owner_id = actor then
    responder := 'customer';
  elsif exists (select 1 from public.vc_support_operators where user_id = actor) then
    responder := 'support';
  else
    raise exception 'REQUEST_UNAVAILABLE' using errcode = '42501';
  end if;
  select * into previous from public.vc_support_messages where id = message_id;
  if found then
    if previous.request_id = thread_id and previous.author = responder then return message_id; end if;
    raise exception 'REQUEST_UNAVAILABLE' using errcode = '42501';
  end if;
  if request.status = 'closed' then raise exception 'REQUEST_CLOSED' using errcode = 'P0001'; end if;
  if (select count(*) from public.vc_support_messages
      where request_id = thread_id and author = responder and created_at > now() - interval '10 minutes') >= 12 then
    raise exception 'SUPPORT_RATE_LIMIT' using errcode = 'P0001';
  end if;
  insert into public.vc_support_messages (id, request_id, actor_id, author, body)
    values (message_id, thread_id, actor, responder, btrim(message_text));
  update public.vc_support_requests
    set status = case responder when 'support' then 'answered' else 'open' end, updated_at = now()
    where id = thread_id;
  return message_id;
end;
$$;

create function public.vc_support_close(thread_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'AUTH_REQUIRED' using errcode = '42501'; end if;
  update public.vc_support_requests as r set status = 'closed', updated_at = case when r.status = 'closed' then r.updated_at else now() end
    where r.id = thread_id
      and (r.owner_id = actor or exists (select 1 from public.vc_support_operators where user_id = actor));
  if not found then raise exception 'REQUEST_UNAVAILABLE' using errcode = '42501'; end if;
  return thread_id;
end;
$$;

revoke all on function public.vc_support_open(uuid, text, text, text), public.vc_support_reply(uuid, uuid, text), public.vc_support_close(uuid) from public, anon, authenticated;
grant execute on function public.vc_support_open(uuid, text, text, text), public.vc_support_reply(uuid, uuid, text), public.vc_support_close(uuid) to authenticated;

commit;
