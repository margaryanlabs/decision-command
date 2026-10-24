-- VETO ONE / verified timestamp receipts. Apply only after review.
-- These are publication-INTENT receipts, not proof of a Telegram message,
-- profitable trading, or independent market observation.
create extension if not exists pgcrypto;

create table if not exists public.veto_one_receipts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  telegram_user_id bigint not null check (telegram_user_id > 0),
  channel_id bigint not null check (channel_id < -1000000),
  title text not null check (char_length(title) between 5 and 100),
  risk_summary text not null check (char_length(risk_summary) between 30 and 750),
  summary_sha256 text not null check (summary_sha256 ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null default clock_timestamp(),
  proof_sha256 text not null check (proof_sha256 ~ '^[0-9a-f]{64}$'),
  unique (telegram_user_id, request_id)
);

create or replace function public.veto_one_seal_receipt() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(NEW.telegram_user_id);
  if (select count(*) from public.veto_one_receipts
      where telegram_user_id = NEW.telegram_user_id and issued_at > clock_timestamp() - interval '1 day') >= 20 then
    raise exception 'VETO_ONE_DAILY_RECEIPT_LIMIT';
  end if;
  NEW.id := gen_random_uuid();
  NEW.issued_at := clock_timestamp();
  -- Seal the exact stored content. Fingerprint is a consistency checksum,
  -- not a cryptographic guarantee against a privileged database operator.
  NEW.proof_sha256 := encode(digest(
    'VETO_ONE_RECEIPT_V1|' || NEW.id::text || '|' || NEW.telegram_user_id::text ||
    '|' || NEW.channel_id::text || '|' || NEW.title || '|' ||
    NEW.summary_sha256 || '|' || to_char(NEW.issued_at at time zone 'UTC',
       'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'), 'sha256'), 'hex');
  return NEW;
end $$;

create or replace function public.veto_one_refuse_mutation() returns trigger
language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  raise exception 'VETO_ONE_RECEIPTS_APPEND_ONLY';
end $$;

drop trigger if exists veto_one_receipt_seal on public.veto_one_receipts;
create trigger veto_one_receipt_seal before insert on public.veto_one_receipts
for each row execute function public.veto_one_seal_receipt();

drop trigger if exists veto_one_receipt_immutable on public.veto_one_receipts;
create trigger veto_one_receipt_immutable before update or delete on public.veto_one_receipts
for each row execute function public.veto_one_refuse_mutation();

alter table public.veto_one_receipts enable row level security;
revoke all on public.veto_one_receipts from public, anon, authenticated;
grant select, insert on public.veto_one_receipts to service_role;
revoke update, delete, truncate on public.veto_one_receipts from service_role;

comment on table public.veto_one_receipts is
 'VETO ONE draft publication-intent receipts; NOT verified Telegram channel posts or trading performance.';
