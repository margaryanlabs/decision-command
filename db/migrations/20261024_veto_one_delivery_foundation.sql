-- VETO ONE / delivery infrastructure, code-only and DISABLED by default.
-- Requires prior receipts, publications, community, pulse, preferences migrations.
-- Never apply to production without a tested rollback, review and explicit approval.

create table if not exists public.veto_one_private_bot_chats (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  active boolean not null default false,
  last_update_id bigint not null default 0,
  started_at timestamptz,
  blocked_at timestamptz,
  updated_at timestamptz not null default clock_timestamp()
);

-- Old UI consent is to save settings; NOT fresh consent to actual delivery.
alter table public.veto_one_notification_preferences
  add column if not exists delivery_consented_at timestamptz;

-- Separate, explicit database kill-switch prevents accidental sends even if
-- someone accidentally enables a server environment variable.
create table if not exists public.veto_one_delivery_control (
  id smallint primary key check (id=1),
  enabled boolean not null default false,
  changed_at timestamptz not null default clock_timestamp()
);
insert into public.veto_one_delivery_control(id,enabled) values(1,false)
  on conflict(id) do nothing;

create table if not exists public.veto_one_delivery_jobs (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null references public.veto_one_private_bot_chats(telegram_user_id),
  receipt_id uuid not null references public.veto_one_receipts(id),
  channel_id bigint not null,
  state text not null default 'pending'
    check(state in ('pending','claimed','sent','failed','suppressed')),
  queued_at timestamptz not null default clock_timestamp(),
  attempted_at timestamptz,
  resolved_at timestamptz,
  telegram_message_id bigint,
  unique(telegram_user_id,receipt_id)
);
create index if not exists veto_one_delivery_pending_idx
  on public.veto_one_delivery_jobs(queued_at,id) where state='pending';
create index if not exists veto_one_delivery_rate_idx
  on public.veto_one_delivery_jobs(telegram_user_id,attempted_at desc)
  where state in ('claimed','sent','failed','suppressed');

alter table public.veto_one_private_bot_chats enable row level security;
alter table public.veto_one_delivery_control enable row level security;
alter table public.veto_one_delivery_jobs enable row level security;
revoke all on public.veto_one_private_bot_chats from public,anon,authenticated;
revoke all on public.veto_one_delivery_control from public,anon,authenticated;
revoke all on public.veto_one_delivery_jobs from public,anon,authenticated;
grant select,insert,update on public.veto_one_private_bot_chats to service_role;
grant select,update on public.veto_one_delivery_control to service_role;
grant select,insert,update on public.veto_one_delivery_jobs to service_role;
revoke delete,truncate on public.veto_one_private_bot_chats from service_role;
revoke delete,truncate on public.veto_one_delivery_jobs from service_role;

-- One trusted Telegram webhook receives /start, /stop and block events. The
-- update_id guard rejects replay or out-of-order updates per private user.
create or replace function public.veto_one_record_private_bot_event(
  p_user_id bigint,p_action text,p_update_id bigint
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare changed bigint;
begin
  if p_user_id is null or p_update_id is null or p_action is null or
     p_user_id<=0 or p_update_id<=0 or p_action not in ('started','stopped','blocked')
    then return false;
  end if;
  insert into public.veto_one_private_bot_chats
    (telegram_user_id,active,last_update_id,started_at,blocked_at)
  values(p_user_id,p_action='started',p_update_id,
    case when p_action='started' then clock_timestamp() else null end,
    case when p_action='started' then null else clock_timestamp() end)
  on conflict(telegram_user_id) do update set
    active=excluded.active,
    last_update_id=excluded.last_update_id,
    started_at=case when excluded.active then clock_timestamp()
      else public.veto_one_private_bot_chats.started_at end,
    blocked_at=case when excluded.active then null else clock_timestamp() end,
    updated_at=clock_timestamp()
  where public.veto_one_private_bot_chats.last_update_id < excluded.last_update_id;
  get diagnostics changed=row_count;
  if changed=0 then return false; end if;
  -- /stop or blocked revokes every previously saved opt-in atomically.
  if p_action<>'started' then
    update public.veto_one_notification_preferences
      set enabled=false, delivery_consented_at=null
      where telegram_user_id=p_user_id;
  end if;
  return true;
end $$;
revoke all on function public.veto_one_record_private_bot_event(bigint,text,bigint)
  from public,anon,authenticated;
grant execute on function public.veto_one_record_private_bot_event(bigint,text,bigint)
  to service_role;

-- No event is enqueued unless the DB kill-switch is explicitly enabled, and
-- the user has FRESH delivery consent (never granted by old settings UI).
create or replace function public.veto_one_queue_publication()
returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if not exists (select 1 from public.veto_one_delivery_control
                 where id=1 and enabled) then return NEW; end if;
  insert into public.veto_one_delivery_jobs
    (telegram_user_id,receipt_id,channel_id)
  select f.telegram_user_id,NEW.receipt_id,NEW.channel_id
    from public.veto_one_pulse_follows f
    join public.veto_one_private_bot_chats c
      on c.telegram_user_id=f.telegram_user_id and c.active
    join public.veto_one_notification_preferences p
      on p.telegram_user_id=f.telegram_user_id
      and p.enabled and p.delivery_consented_at is not null
    join public.veto_one_community_channels d
      on d.channel_id=f.channel_id and d.listed
   where f.channel_id=NEW.channel_id
  on conflict(telegram_user_id,receipt_id) do nothing;
  return NEW;
end $$;
drop trigger if exists veto_one_queue_publication_trigger
  on public.veto_one_publications;
create trigger veto_one_queue_publication_trigger after insert on public.veto_one_publications
for each row execute function public.veto_one_queue_publication();

-- A claimed job is NEVER automatically retried after an ambiguous network
-- attempt, preventing duplicate messages if Telegram succeeds but DB fails.
create or replace function public.veto_one_claim_delivery_job()
returns table(job_id bigint,telegram_user_id bigint,receipt_id uuid,message_text text)
language plpgsql security invoker set search_path=public,pg_temp as $$
declare job record;
declare cap integer;
declare attempts integer;
declare last_attempt timestamptz;
begin
  if not exists (select 1 from public.veto_one_delivery_control where id=1 and enabled)
    then return; end if;
  for job in
    select j.id,j.telegram_user_id,j.receipt_id,j.channel_id,p.frequency
    from public.veto_one_delivery_jobs j
    join public.veto_one_private_bot_chats c
      on c.telegram_user_id=j.telegram_user_id and c.active
    join public.veto_one_notification_preferences p
      on p.telegram_user_id=j.telegram_user_id
      and p.enabled and p.delivery_consented_at is not null
    join public.veto_one_pulse_follows f
      on f.telegram_user_id=j.telegram_user_id and f.channel_id=j.channel_id
    join public.veto_one_community_channels d on d.channel_id=j.channel_id and d.listed
    where j.state='pending'
    order by j.queued_at,j.id
    limit 10 for update of j skip locked
  loop
    perform pg_advisory_xact_lock(job.telegram_user_id);
    select count(*), max(j.attempted_at)
      into attempts,last_attempt
      from public.veto_one_delivery_jobs j
      where j.telegram_user_id=job.telegram_user_id
        and j.attempted_at > clock_timestamp()-interval '24 hours'
        and j.state in ('claimed','sent','failed');
    cap:=case when job.frequency='daily' then 1 else 3 end;
    if attempts>=cap or
       (last_attempt is not null and last_attempt>clock_timestamp()-interval '60 minutes') then
      update public.veto_one_delivery_jobs set state='suppressed',resolved_at=clock_timestamp()
        where id=job.id;
      continue;
    end if;
    update public.veto_one_delivery_jobs set state='claimed',attempted_at=clock_timestamp()
      where id=job.id;
    job_id:=job.id;
    telegram_user_id:=job.telegram_user_id;
    receipt_id:=job.receipt_id;
    select 'VETO ONE · Проверенная публикация' || E'\n' ||
      r.risk_summary || E'\nКвитанция VETO: ' || r.id::text into message_text
      from public.veto_one_receipts r where r.id=job.receipt_id;
    if message_text is null then
      update public.veto_one_delivery_jobs set state='failed',resolved_at=clock_timestamp()
      where id=job.id;
      continue;
    end if;
    return next;
    return;
  end loop;
end $$;
revoke all on function public.veto_one_claim_delivery_job() from public,anon,authenticated;
grant execute on function public.veto_one_claim_delivery_job() to service_role;

create or replace function public.veto_one_complete_delivery_job(
  p_job_id bigint,p_sent boolean,p_message_id bigint default null
) returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
declare changed bigint;
begin
  if p_job_id<=0 or (p_sent and (p_message_id is null or p_message_id<=0))
    then return false; end if;
  update public.veto_one_delivery_jobs set
    state=case when p_sent then 'sent' else 'failed' end,
    telegram_message_id=case when p_sent then p_message_id else null end,
    resolved_at=clock_timestamp()
  where id=p_job_id and state='claimed';
  get diagnostics changed=row_count;
  return changed=1;
end $$;
revoke all on function public.veto_one_complete_delivery_job(bigint,boolean,bigint)
  from public,anon,authenticated;
grant execute on function public.veto_one_complete_delivery_job(bigint,boolean,bigint)
  to service_role;

comment on table public.veto_one_delivery_control is
  'Explicit database kill switch, FALSE by default. Do not enable before fresh delivery consent and a separate release.';
comment on table public.veto_one_delivery_jobs is
  'At-most-once notification delivery attempts, not a guarantee of delivery. Claimed jobs never auto-retry.';

-- Revalidate immediately before the irreversible HTTP request to Telegram.
create or replace function public.veto_one_delivery_still_allowed(p_job_id bigint)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_job_id is null or p_job_id<=0 then return false; end if;
  return exists (
    select 1 from public.veto_one_delivery_jobs j
    join public.veto_one_private_bot_chats c
      on c.telegram_user_id=j.telegram_user_id and c.active
    join public.veto_one_notification_preferences p
      on p.telegram_user_id=j.telegram_user_id
      and p.enabled and p.delivery_consented_at is not null
    join public.veto_one_pulse_follows f
      on f.telegram_user_id=j.telegram_user_id and f.channel_id=j.channel_id
    join public.veto_one_community_channels d
      on d.channel_id=j.channel_id and d.listed
    where j.id=p_job_id and j.state='claimed'
      and exists(select 1 from public.veto_one_delivery_control
                 where id=1 and enabled)
  );
end $$;
revoke all on function public.veto_one_delivery_still_allowed(bigint)
  from public,anon,authenticated;
grant execute on function public.veto_one_delivery_still_allowed(bigint) to service_role;

-- If Telegram refuses the private chat, stop future deliveries immediately,
-- without manufacturing a Telegram webhook update_id.
create or replace function public.veto_one_revoke_delivery_after_denial(p_user_id bigint)
returns boolean language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if p_user_id is null or p_user_id<=0 then return false; end if;
  update public.veto_one_private_bot_chats
    set active=false,blocked_at=clock_timestamp(),updated_at=clock_timestamp()
    where telegram_user_id=p_user_id;
  update public.veto_one_notification_preferences
    set enabled=false,delivery_consented_at=null
    where telegram_user_id=p_user_id;
  return true;
end $$;
revoke all on function public.veto_one_revoke_delivery_after_denial(bigint)
  from public,anon,authenticated;
grant execute on function public.veto_one_revoke_delivery_after_denial(bigint) to service_role;
