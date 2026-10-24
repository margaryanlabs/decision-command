-- VETO ONE: append-only evidence of an ORIGINAL channel_post received from Telegram.
-- Never infer trading performance, signal correctness, or a guaranteed return.
-- Apply only after 20261024_veto_one_receipts.sql, reviewed offline.
create table if not exists public.veto_one_publications (
  receipt_id uuid primary key references public.veto_one_receipts(id),
  channel_id bigint not null,
  message_id bigint not null check (message_id > 0),
  telegram_posted_at timestamptz not null,
  observed_at timestamptz not null default clock_timestamp(),
  message_sha256 text not null check (message_sha256 ~ '^[0-9a-f]{64}$'),
  unique (channel_id,message_id)
);
create or replace function public.veto_one_seal_publication() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare parent_channel bigint;
declare parent_issued timestamptz;
begin
  select channel_id,issued_at into parent_channel,parent_issued
    from public.veto_one_receipts where id=NEW.receipt_id;
  if parent_channel is null or parent_channel<>NEW.channel_id then
    raise exception 'VETO_ONE_CHANNEL_MISMATCH';
  end if;
  if NEW.telegram_posted_at < parent_issued - interval '1 minute' or
      NEW.telegram_posted_at > clock_timestamp() + interval '2 minutes' then
    raise exception 'VETO_ONE_POST_TIME_INVALID';
  end if;
  NEW.observed_at:=clock_timestamp();
  return NEW;
end $$;
drop trigger if exists veto_one_publication_seal on public.veto_one_publications;
create trigger veto_one_publication_seal before insert on public.veto_one_publications
for each row execute function public.veto_one_seal_publication();

drop trigger if exists veto_one_publication_immutable on public.veto_one_publications;
create trigger veto_one_publication_immutable before update or delete on public.veto_one_publications
for each row execute function public.veto_one_refuse_mutation();

alter table public.veto_one_publications enable row level security;
revoke all on public.veto_one_publications from public,anon,authenticated;
grant select,insert on public.veto_one_publications to service_role;
revoke update,delete,truncate on public.veto_one_publications from service_role;
comment on table public.veto_one_publications is
 'Observed exact matching Telegram channel_post; NOT independent verification of the trading result.';
