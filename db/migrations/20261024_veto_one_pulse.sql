-- VETO ONE Pulse: per-Telegram-user channel follows; no notifications enabled.
-- Code-only migration; must NOT be applied until explicit release approval.
create table if not exists public.veto_one_pulse_follows (
  telegram_user_id bigint not null check(telegram_user_id > 0),
  channel_id bigint not null references public.veto_one_community_channels(channel_id),
  followed_at timestamptz not null default clock_timestamp(),
  primary key (telegram_user_id, channel_id)
);
create index if not exists veto_one_pulse_follows_channel_idx
  on public.veto_one_pulse_follows(channel_id);
alter table public.veto_one_pulse_follows enable row level security;
revoke all on public.veto_one_pulse_follows from public, anon, authenticated;
grant select, insert, delete on public.veto_one_pulse_follows to service_role;
revoke update, truncate on public.veto_one_pulse_follows from service_role;
comment on table public.veto_one_pulse_follows is
  'Private, explicitly selected Telegram channel follows. No bot messaging or trading events are authorized.';
