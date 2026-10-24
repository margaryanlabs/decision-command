-- VETO ONE / explicit Telegram notification consent, disabled by default.
-- Code-only migration: DO NOT apply until approved. Apply after pulse follows.
-- Subscription to a channel does not enable direct-message notifications.
create table if not exists public.veto_one_notification_preferences (
  telegram_user_id bigint primary key check (telegram_user_id > 0),
  enabled boolean not null default false,
  frequency text not null default 'daily'
    check (frequency in ('daily','limited')),
  consent_version smallint not null default 1 check(consent_version = 1),
  consented_at timestamptz,
  disabled_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  constraint veto_one_notification_consent_required check (
    not enabled or consented_at is not null
  )
);
-- Prevent caller-supplied fake consent timestamps or a forged consent version.
create or replace function public.veto_one_notification_audit()
returns trigger language plpgsql security invoker
set search_path=public,pg_temp as $$
begin
  NEW.updated_at := clock_timestamp();
  NEW.consent_version := 1;
  if NEW.enabled then
    if TG_OP='INSERT' or not OLD.enabled then
      NEW.consented_at := clock_timestamp();
    else
      NEW.consented_at := OLD.consented_at;
    end if;
    NEW.disabled_at := null;
  else
    if TG_OP='INSERT' or OLD.enabled then
      NEW.disabled_at := clock_timestamp();
    else
      NEW.disabled_at := OLD.disabled_at;
    end if;
    if TG_OP='UPDATE' then NEW.consented_at := OLD.consented_at; end if;
  end if;
  return NEW;
end $$;
drop trigger if exists veto_one_notification_audit_trigger
  on public.veto_one_notification_preferences;
create trigger veto_one_notification_audit_trigger before insert or update
  on public.veto_one_notification_preferences
  for each row execute function public.veto_one_notification_audit();

alter table public.veto_one_notification_preferences enable row level security;
revoke all on public.veto_one_notification_preferences from public, anon, authenticated;
grant select, insert, update, delete on public.veto_one_notification_preferences to service_role;
comment on table public.veto_one_notification_preferences is
  'Private explicit notification consent. Following channels does not opt in. No delivery workers or scheduler enabled in this migration.';
