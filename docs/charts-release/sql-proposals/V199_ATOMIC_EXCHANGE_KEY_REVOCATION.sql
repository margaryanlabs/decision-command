-- VETO Charts V199 - atomic owner-scoped exchange secret erasure.
-- Applies ONLY to isolated Charts LABS2 Supabase project zomtqhwbkzvgbaxfzxvs.
-- Replacing multi-request check + update with ONE transaction prevents
-- accidental credential erasure while a reconciliation or incident is pending.
-- This migration cannot submit or cancel exchange orders and leaves LIVE OFF.
begin;
create or replace function public.vc_live_revoke_exchange_account(
 p_owner_id uuid,
 p_account_id uuid
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
begin
 if p_owner_id is null or p_account_id is null
 then return 'INVALID_REQUEST'; end if;
 -- Reservations and dispatch claims lock this same row, so a REVOKED row
 -- cannot race with a previously authorized new outbound exchange POST.
 select * into a from public.vc_live_exchange_accounts
 where owner_id=p_owner_id and id=p_account_id for update;
 if not found then return 'ACCOUNT_NOT_FOUND'; end if;
 if a.status='REVOKED' then return 'ALREADY_REVOKED'; end if;
 if a.status not in ('PAUSED','LIVE_PENDING') then
  return 'PAUSE_REQUIRED';
 end if;
 if exists (
   select 1 from public.vc_live_order_intents o
   where o.owner_id=p_owner_id and o.account_id=p_account_id
   and o.state in ('RESERVED','DISPATCHING','ACKNOWLEDGED',
                   'UNKNOWN','OPEN','PARTIALLY_FILLED')
 ) then return 'RECONCILE_BEFORE_KEY_ERASURE'; end if;
 if exists (
   select 1 from public.vc_live_exchange_incidents i
   where i.owner_id=p_owner_id and i.account_id=p_account_id
     and i.resolved_at is null
 ) then return 'UNRESOLVED_INCIDENT_REQUIRES_REVIEW'; end if;

 update public.vc_live_exchange_accounts
  set status='REVOKED',encrypted_credentials=null,
      updated_at=clock_timestamp()
 where id=p_account_id and owner_id=p_owner_id
   and status in ('PAUSED','LIVE_PENDING');
 if not found then return 'CONCURRENT_STATE_CHANGED'; end if;
 return 'KEY_ERASED_AUDIT_RETAINED';
end;
$$;
revoke all on function public.vc_live_revoke_exchange_account(
 uuid,uuid) from public,anon,authenticated;
grant execute on function public.vc_live_revoke_exchange_account(
 uuid,uuid) to service_role;
commit;
