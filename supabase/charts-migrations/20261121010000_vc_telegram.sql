begin;

create table public.vc_telegram_identities (
  telegram_id bigint primary key check (telegram_id > 0),
  owner_id uuid unique references auth.users(id) on delete cascade,
  username text,
  locale text not null default 'en' check (locale in ('en','ru')),
  bot_available boolean not null default false,
  preferences jsonb not null default '{"enabled":false,"critical":true,"important":true,"informational":false,"timezone":"UTC","quiet":null,"instruments":[],"venues":[],"strategies":[],"events":[]}',
  created_at timestamptz not null default now()
);

create table public.vc_telegram_sessions (
  token_hash text primary key,
  init_hash text not null unique,
  telegram_id bigint not null references public.vc_telegram_identities on delete cascade,
  expires_at timestamptz not null default now() + interval '8 hours'
);
create index on public.vc_telegram_sessions (telegram_id);
create index on public.vc_telegram_sessions (expires_at);

create table public.vc_telegram_links (
  code_hash text primary key,
  telegram_id bigint not null unique references public.vc_telegram_identities on delete cascade,
  session_hash text not null references public.vc_telegram_sessions on delete cascade,
  approved_owner uuid references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '10 minutes'
);

create table public.vc_telegram_audit (
  id bigint generated always as identity primary key,
  owner_id uuid references auth.users(id) on delete set null,
  operation text not null,
  created_at timestamptz not null default now()
);

create table public.vc_telegram_limits (
  subject text not null,
  bucket bigint not null,
  hits integer not null default 1,
  primary key(subject,bucket)
);
create index on public.vc_telegram_limits(bucket);

create table public.vc_telegram_jobs (
  id bigint generated always as identity primary key,
  dedup_key text not null unique,
  kind text not null check (kind in ('update','notification','publication')),
  payload jsonb not null,
  telegram_id bigint references public.vc_telegram_identities on delete cascade,
  state text not null default 'queued' check (state in ('queued','working','completed','failed','uncertain')),
  next_at timestamptz not null default now(),
  lease_until timestamptz,
  attempts integer not null default 0,
  result_code text,
  completed_at timestamptz
);
create index on public.vc_telegram_jobs(kind, next_at) where state in ('queued','working');

create table public.vc_telegram_channel_candidates (
  chat_id bigint primary key check (chat_id < 0),
  username text,
  title text not null,
  can_post boolean not null,
  observed_at timestamptz not null default now()
);

create table public.vc_telegram_editorial (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('market-briefing','market-intelligence','helix-research','quantitative','risk','macro','product','academy','weekly')),
  title text not null check (length(title) between 1 and 140),
  body text not null check (length(body) between 1 and 2600),
  sources jsonb not null check (jsonb_typeof(sources)='array' and jsonb_array_length(sources) between 1 and 5),
  observed_at timestamptz not null,
  fingerprint text not null unique,
  state text not null default 'draft' check (state in ('draft','approved','scheduled','publishing','published','failed','uncertain','rejected','archived')),
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  scheduled_at timestamptz,
  published_at timestamptz,
  telegram_message_id bigint,
  updated_at timestamptz not null default now()
);

create table public.vc_telegram_wallet_challenges (
  nonce_hash text primary key,
  telegram_id bigint not null references public.vc_telegram_identities on delete cascade,
  session_hash text not null references public.vc_telegram_sessions on delete cascade,
  expires_at timestamptz not null default now() + interval '5 minutes'
);
create index on public.vc_telegram_wallet_challenges (telegram_id);

create table public.vc_telegram_wallets (
  telegram_id bigint primary key references public.vc_telegram_identities on delete cascade,
  address text not null,
  network text not null check (network in ('-239','-3')),
  verified_at timestamptz not null default now()
);

create table public.vc_telegram_stars_invoices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  telegram_id bigint not null,
  plan text not null check (plan in ('PLUS','PRO')),
  amount integer not null check (amount between 1 and 10000),
  test boolean not null,
  created_at timestamptz not null default now(),
  prechecked_at timestamptz,
  expires_at timestamptz not null default now() + interval '15 minutes',
  first_charge text,
  cancelled_at timestamptz
);
create index on public.vc_telegram_stars_invoices (owner_id, test, expires_at desc);

create table public.vc_telegram_stars_receipts (
  charge_id text primary key,
  invoice_id uuid not null references public.vc_telegram_stars_invoices on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  refunded_at timestamptz,
  check (ends_at > starts_at)
);
create index on public.vc_telegram_stars_receipts (invoice_id, ends_at desc);

-- Browser access uses owner-authenticated application routes. No client can write receipts,
-- issue its own sessions or read another user's Telegram identity or outbox payload.
do $$
declare n text;
begin
for n in select tablename from pg_tables where schemaname='public' and tablename like 'vc_telegram_%'
loop
  execute format('alter table public.%I enable row level security', n);
  execute format('revoke all on public.%I from public, anon, authenticated', n);
  execute format('grant select,insert,update,delete on public.%I to service_role', n);
end loop;
end
$$;

create function public.vc_telegram_login(p_id bigint,p_username text,p_locale text,p_init text,p_token text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  insert into public.vc_telegram_identities(telegram_id, username, locale)
    values (p_id,p_username,p_locale) on conflict(telegram_id) do nothing;
  insert into public.vc_telegram_sessions(token_hash,init_hash,telegram_id)
    values(p_token,p_init,p_id) on conflict (init_hash) do nothing;
  return found;
end
$$;

create function public.vc_telegram_rate(p_subject text,p_max integer,p_window integer)
returns boolean language sql security invoker set search_path='' as $$
  insert into public.vc_telegram_limits as l(subject,bucket)
    values (p_subject,(extract(epoch from now())::bigint / p_window) * p_window)
    on conflict (subject,bucket) do update set hits=l.hits+1
    returning hits<=p_max
$$;

create function public.vc_telegram_link_finish(p_id bigint,p_session text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare pending public.vc_telegram_links;
begin
  perform 1 from public.vc_telegram_identities where telegram_id=p_id and owner_id is null for update;
  if not found then return false; end if;
  delete from public.vc_telegram_links where telegram_id=p_id and session_hash=p_session
    and expires_at>now() and approved_owner is not null returning * into pending;
  if not found then return false; end if;
  begin
    update public.vc_telegram_identities set owner_id=pending.approved_owner where telegram_id=p_id;
  exception when unique_violation then return false;
  end;
  insert into public.vc_telegram_audit(owner_id,operation) values(pending.approved_owner,'telegram_linked');
  return true;
end
$$;

create function public.vc_telegram_unlink(p_owner uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare tid bigint;
begin
  update public.vc_telegram_identities set owner_id=null, bot_available=false,
    preferences=preferences || '{"enabled":false}'::jsonb where owner_id=p_owner returning telegram_id into tid;
  if tid is null then return false; end if;
  delete from public.vc_telegram_jobs where telegram_id=tid and kind='notification';
  delete from public.vc_telegram_wallets where telegram_id=tid;
  delete from public.vc_telegram_sessions where telegram_id=tid;
  insert into public.vc_telegram_audit(owner_id,operation) values(p_owner,'telegram_unlinked');
  return true;
end
$$;

create function public.vc_telegram_claim(p_kind text)
returns setof public.vc_telegram_jobs language sql security invoker set search_path='' as $$
  update public.vc_telegram_jobs j set state='working',attempts=j.attempts+1,
    lease_until=now()+interval '90 seconds'
  where j.id in (
    select id from public.vc_telegram_jobs where kind=p_kind and (
      (state='queued' and next_at<=now()) or
      (kind='update' and state='working' and lease_until<now() and (
        payload ? 'my_chat_member' or (payload->'message') ?| array['successful_payment','refunded_payment']
      ))
    )
    order by next_at,id for update skip locked limit 1
  ) returning j.*
$$;

create function public.vc_telegram_channel_transition(p_id uuid,p_actor uuid,p_action text,p_at timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
declare d public.vc_telegram_editorial;
begin
  select * into d from public.vc_telegram_editorial where id=p_id for update;
  if not found then return 'not_found'; end if;
  case
    when p_action='approve' and d.state='draft' then
      update public.vc_telegram_editorial set state='approved',approved_by=p_actor,updated_at=now() where id=p_id;
    when p_action='reject' and d.state in ('draft','approved','scheduled') then
      update public.vc_telegram_editorial set state='rejected',updated_at=now() where id=p_id;
      delete from public.vc_telegram_jobs where dedup_key='channel:'||p_id and state='queued';
    when p_action='archive' and d.state in ('draft','approved','rejected','published','failed','uncertain') then
      update public.vc_telegram_editorial set state='archived',updated_at=now() where id=p_id;
    when p_action='schedule' and d.state in ('approved','scheduled') and p_at between now()-interval '1 minute' and now()+interval '30 days' then
      insert into public.vc_telegram_jobs(dedup_key,kind,payload,next_at)
        values ('channel:'||p_id,'publication',jsonb_build_object('id',p_id),p_at)
        on conflict(dedup_key) do update set next_at=excluded.next_at where vc_telegram_jobs.state='queued';
      if not found then return 'conflict'; end if;
      update public.vc_telegram_editorial set state='scheduled',scheduled_at=p_at,updated_at=now() where id=p_id;
    else return 'conflict';
  end case;
  insert into public.vc_telegram_audit(owner_id,operation) values(p_actor,'channel_'||p_action);
  return 'ok';
end
$$;

create function public.vc_telegram_wallet_verify(p_id bigint,p_session text,p_nonce text,p_address text,p_network text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  delete from public.vc_telegram_wallet_challenges where nonce_hash=p_nonce and telegram_id=p_id
    and session_hash=p_session and expires_at>now();
  if not found then return false; end if;
  insert into public.vc_telegram_wallets(telegram_id,address,network)
    values(p_id,p_address,p_network) on conflict (telegram_id) do update
      set address=excluded.address,network=excluded.network,verified_at=now();
  return true;
end
$$;

create function public.vc_telegram_stars_precheck(p_invoice uuid,p_tg bigint,p_amount integer,p_test boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare i public.vc_telegram_stars_invoices;
begin
  select * into i from public.vc_telegram_stars_invoices where id=p_invoice;
  if not found or i.telegram_id<>p_tg or i.amount<>p_amount or i.test<>p_test then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(i.owner_id::text, 714));
  if not exists (select 1 from public.vc_telegram_identities where telegram_id=p_tg and owner_id=i.owner_id)
    or exists (
      select 1 from public.vc_telegram_stars_invoices j where j.owner_id=i.owner_id and j.test=p_test
        and j.id<>i.id and (
          (j.prechecked_at is not null and j.first_charge is null and j.cancelled_at is null and j.expires_at>now())
          or exists(select 1 from public.vc_telegram_stars_receipts r where r.invoice_id=j.id and r.refunded_at is null and r.ends_at>now())
        )
    ) then return false; end if;
  if not p_test and (
    exists(select 1 from public.vc_billing_memberships m where m.user_id=i.owner_id
      and m.status in ('active','cancel_at_period_end') and m.active_until>now())
    or exists(select 1 from public.vc_billing_orders o where o.user_id=i.owner_id
      and o.status in ('created','waiting','confirming','confirmed','sending','partially_paid'))
    or exists(select 1 from public.vc_entitlements e where e.user_id=i.owner_id
      and e.tier='PRO' and e.active_until>now())
  ) then return false; end if;
  update public.vc_telegram_stars_invoices set prechecked_at=coalesce(prechecked_at,now())
    where id=p_invoice and expires_at>now() and first_charge is null and cancelled_at is null;
  return found;
end
$$;

create function public.vc_telegram_stars_commit(p_invoice uuid,p_tg bigint,p_amount integer,p_test boolean,
  p_charge text,p_first boolean,p_refund boolean,p_paid_at timestamptz,p_ends_at timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
declare i public.vc_telegram_stars_invoices;
begin
  select * into i from public.vc_telegram_stars_invoices where id=p_invoice for update;
  if not found or i.telegram_id<>p_tg or i.amount<>p_amount or i.test<>p_test or i.prechecked_at is null
    then return 'rejected'; end if;
  if exists (select 1 from public.vc_telegram_stars_receipts where charge_id=p_charge and invoice_id<>i.id)
    then return 'rejected'; end if;
  if p_refund then
    update public.vc_telegram_stars_receipts set refunded_at=coalesce(refunded_at,now())
      where invoice_id=i.id and charge_id=p_charge;
    if not found then return 'pending'; end if;
    return 'refunded';
  end if;
  if exists (select 1 from public.vc_telegram_stars_receipts where charge_id=p_charge and invoice_id=i.id)
    then return 'duplicate'; end if;
  if not p_first and i.first_charge is null then return 'pending'; end if;
  if p_first and (i.first_charge is not null or p_paid_at < i.created_at-interval '1 minute'
    or p_paid_at>i.expires_at+interval '10 minutes') then return 'rejected'; end if;
  if p_paid_at is null or p_ends_at is null or p_ends_at<=p_paid_at or p_ends_at>p_paid_at+interval '32 days'
    or p_paid_at>now()+interval '1 minute' then return 'rejected'; end if;
  insert into public.vc_telegram_stars_receipts(charge_id,invoice_id,starts_at,ends_at)
    values(p_charge,i.id,p_paid_at,p_ends_at) on conflict do nothing;
  if not found then return 'rejected'; end if;
  if p_first then update public.vc_telegram_stars_invoices set first_charge=p_charge where id=i.id; end if;
  return 'accepted';
end
$$;

create view public.vc_telegram_active_stars with (security_invoker=true) as
  select distinct on (i.owner_id) i.owner_id as user_id, i.plan as plan_code,
    case when i.cancelled_at is null then 'active' else 'cancel_at_period_end' end as status,
    r.starts_at as active_from,r.ends_at as active_until
  from public.vc_telegram_stars_invoices i join public.vc_telegram_stars_receipts r on r.invoice_id=i.id
  where not i.test and r.refunded_at is null and r.starts_at<=now() and r.ends_at>now()
  order by i.owner_id,case i.plan when 'PRO' then 2 else 1 end desc,r.ends_at desc;

create function public.vc_telegram_queue_reports()
returns void language sql security invoker set search_path='' as $$
  insert into public.vc_telegram_jobs(dedup_key,kind,telegram_id,payload)
  select 'report:'||i.telegram_id||':'||r.days||':'||local_time.t::date,'notification',i.telegram_id,
    jsonb_build_object('owner',i.owner_id,'reportDays',r.days)
  from public.vc_telegram_identities i
  join pg_timezone_names z on z.name=i.preferences->>'timezone'
  cross join lateral (select now() at time zone z.name as t) local_time
  cross join (values(1,'daily'),(7,'weekly')) r(days,preference)
  where i.owner_id is not null and i.bot_available and i.preferences->>'enabled'='true'
    and i.preferences->>r.preference='true' and extract(hour from local_time.t)=9
    and (r.days=1 or extract(isodow from local_time.t)=1)
  on conflict(dedup_key) do nothing
$$;

create function public.vc_telegram_maintenance()
returns void language plpgsql security invoker set search_path='' as $$
begin
  update public.vc_telegram_editorial e set state='uncertain',updated_at=now()
    where state='publishing' and exists(
      select 1 from public.vc_telegram_jobs j where j.dedup_key='channel:'||e.id and
        j.state='working' and j.lease_until<now()
    );
  update public.vc_telegram_jobs set state='uncertain',result_code='LEASE_EXPIRED',completed_at=now(),
    payload=case when kind='publication' then payload else '{}'::jsonb end
    where state='working' and lease_until<now() and (
      kind<>'update' or not (payload ? 'my_chat_member' or
        coalesce(payload->'message','{}'::jsonb) ?| array['successful_payment','refunded_payment'])
    );
  delete from public.vc_telegram_sessions where expires_at<now();
  delete from public.vc_telegram_links where expires_at<now();
  delete from public.vc_telegram_wallet_challenges where expires_at<now();
  delete from public.vc_telegram_limits where bucket<extract(epoch from now()-interval '1 day');
  delete from public.vc_telegram_jobs where kind<>'publication' and completed_at<now()-interval '30 days';
end
$$;

create function public.vc_telegram_web_invoice_guard()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.status<>'created' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,714));
  if exists(select 1 from public.vc_telegram_active_stars s where s.user_id=new.user_id)
    or exists(select 1 from public.vc_telegram_stars_invoices i
      where i.owner_id=new.user_id and not i.test and i.first_charge is null and i.cancelled_at is null
        and i.prechecked_at is not null and i.expires_at>now()) then
    raise exception 'STARS_MEMBERSHIP_ACTIVE';
  end if;
  return new;
end
$$;
create trigger vc_telegram_checkout_guard before insert on public.vc_billing_orders
  for each row execute function public.vc_telegram_web_invoice_guard();

-- Attach to the existing Paper projection only when its ledger is installed.
-- The operator can re-run this hook installation after the Paper migration.
create function public.vc_telegram_paper_alert()
returns trigger language plpgsql security invoker set search_path='' as $$
declare instrument text; uid uuid; st text; tid bigint; kind text; priority text; why text; event_at timestamptz; bucket text;
begin
  if tg_table_name='vc_helix_paper_runs' then
    if old.status is not distinct from new.status then return new; end if;
    instrument:=new.symbol; uid:=new.owner_user_id; st:=new.status; event_at:=new.updated_at;
    kind:=case st when 'RUNNING' then 'PAPER_STARTED' when 'PAUSED' then 'PAPER_PAUSED' when 'RISK_HALTED' then 'RISK_FIREWALL' end;
    priority:=case when st='RISK_HALTED' then 'critical' else 'important' end;
    why:='LEDGER_STATUS_CHANGED';
    bucket:=new.id::text||':'||st||':'||event_at::text;
  else
    if new.event_jsonb->>'mode'<>'FORWARD_PAPER_ONLY' or new.chain_hash !~ '^[a-f0-9]{64}$' then return new; end if;
    select r.symbol,r.owner_user_id,r.status into instrument,uid,st from public.vc_helix_paper_runs r where r.id=new.run_id;
    st:=coalesce(new.state_after_jsonb->>'status',st);
    event_at:=new.exchange_at;
    kind:=case new.event_jsonb->>'action'
      when 'WAIT' then 'WAIT' when 'NO_TRADE' then 'ENTRY_DECLINED'
      when 'OPEN' then 'PAPER_POSITION_OPENED' when 'CLOSE' then 'PAPER_POSITION_CLOSED' end;
    priority:=case when kind in ('WAIT','ENTRY_DECLINED') then 'informational' else 'important' end;
    why:=coalesce(new.event_jsonb->>'reason','');
    bucket:=case when priority='informational' then new.run_id::text||':'||kind||':'||
      (extract(epoch from new.exchange_at)::bigint/3600)::text else new.chain_hash end;
  end if;
  if kind is null or uid is null or event_at is null or why !~ '^[A-Z0-9_]{1,96}$' then return new; end if;
  select telegram_id into tid from public.vc_telegram_identities where owner_id=uid and bot_available
    and preferences->>'enabled'='true';
  if tid is null then return new; end if;
  insert into public.vc_telegram_jobs(dedup_key,kind,telegram_id,payload)
    values ('paper:'||bucket,'notification',tid,jsonb_build_object('owner',uid,'event',jsonb_build_object(
      'category',kind,'importance',priority,'instrument',instrument,'source','HELIX Paper Ledger',
      'strategy','HELIX','mode','Paper','reason',why,'status',st,'when',event_at)))
    on conflict(dedup_key) do nothing;
  return new;
exception when others then
  raise warning 'VETO Telegram could not queue a Paper receipt (%)',SQLSTATE;
  return new;
end
$$;

create function public.vc_telegram_install_paper_hooks()
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if to_regclass('public.vc_helix_paper_runs') is null or to_regclass('public.vc_helix_paper_ticks') is null then return false; end if;
  if not exists(select 1 from pg_trigger where tgname='vc_telegram_paper_status' and tgrelid='public.vc_helix_paper_runs'::regclass) then
    create trigger vc_telegram_paper_status after update of status on public.vc_helix_paper_runs
      for each row execute function public.vc_telegram_paper_alert();
  end if;
  if not exists(select 1 from pg_trigger where tgname='vc_telegram_paper_tick' and tgrelid='public.vc_helix_paper_ticks'::regclass) then
    create trigger vc_telegram_paper_tick after insert on public.vc_helix_paper_ticks
      for each row execute function public.vc_telegram_paper_alert();
  end if;
  return true;
end
$$;
select public.vc_telegram_install_paper_hooks();

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'vc_telegram_%'
  loop
    execute format('revoke all on function %s from public,anon,authenticated',f);
    execute format('grant execute on function %s to service_role',f);
  end loop;
end
$$;
revoke all on public.vc_telegram_active_stars from public,anon,authenticated;
grant select on public.vc_telegram_active_stars to service_role;
revoke all on sequence public.vc_telegram_jobs_id_seq,public.vc_telegram_audit_id_seq from public,anon,authenticated;
grant usage on sequence public.vc_telegram_jobs_id_seq,public.vc_telegram_audit_id_seq to service_role;

commit;
