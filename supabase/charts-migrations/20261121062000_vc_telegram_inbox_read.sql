begin;
set local lock_timeout = '3s';
alter table public.vc_telegram_identities
  add column if not exists paper_inbox_read_at timestamptz;
commit;
