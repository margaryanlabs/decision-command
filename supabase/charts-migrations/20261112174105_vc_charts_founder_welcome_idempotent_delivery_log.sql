-- LABS2 Charts only. Applied 2026-11-12, not institutional Supabase.
create table if not exists public.vc_mail_deliveries (
 user_id uuid not null references auth.users(id) on delete restrict,
 kind text not null default 'founder_welcome' check (kind='founder_welcome'),
 status text not null default 'claimed' check (status in ('claimed','sent','failed','uncertain')),
 provider_message_id text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (user_id,kind)
);
alter table public.vc_mail_deliveries enable row level security;
revoke all on table public.vc_mail_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.vc_mail_deliveries to service_role;
-- No customer-facing policies. Existing user sessions cannot access the mail ledger.
create or replace function public.vc_claim_founder_welcome(p_user_id uuid)
returns boolean
language plpgsql security invoker set search_path=''
as $$
declare inserted_count integer;
begin
 insert into public.vc_mail_deliveries(user_id,kind,status)
  values(p_user_id,'founder_welcome','claimed')
  on conflict do nothing;
 get diagnostics inserted_count=row_count;
 return inserted_count=1;
end
$$;
revoke all on function public.vc_claim_founder_welcome(uuid) from public,anon,authenticated;
grant execute on function public.vc_claim_founder_welcome(uuid) to service_role;
