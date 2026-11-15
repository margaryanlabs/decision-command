-- VETO Charts V196 / LABS2 ONLY: expire strictly unclaimed reservations.
-- Must NEVER touch an order with DISPATCHING or later state: provider may fill it.
-- The V195 code transitions RESERVED -> DISPATCHING DURABLY before any HTTP POST.
-- Only safe because the Charts LABS2 order ledger had zero rows at V195 install.
-- APPLIED 2026-11-15 to LABS2 Charts z o m t q h w b k z v g b a x f z x v s ONLY.
-- Migration: veto_charts_v196_expire_never_dispatched_orders. Do not reapply in Intelligence.
create or replace function public.vc_live_expire_unclaimed_reservation(
 p_owner_id uuid,p_client_order_id text
) returns text
language plpgsql security invoker set search_path='' as $$
declare
 o public.vc_live_order_intents%rowtype;
begin
 if p_owner_id is null or p_client_order_id is null or
    p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$'
 then return 'INVALID_REQUEST'; end if;

 select * into o from public.vc_live_order_intents
 where owner_id=p_owner_id and client_order_id=p_client_order_id
 for update;
 if not found then return 'ORDER_NOT_FOUND'; end if;
 -- This check and UPDATE operate under the same order row lock as the
 -- V195 claim: claiming DISPATCHING first makes expiration impossible.
 if o.state<>'RESERVED' then return 'NOT_RESERVED'; end if;
 if o.created_at>clock_timestamp()-interval '2 minutes'
 then return 'RESERVATION_TOO_RECENT'; end if;

 update public.vc_live_order_intents
  set state='REJECTED',updated_at=clock_timestamp()
  where id=o.id and state='RESERVED';
 if not found then return 'CONCURRENT_TRANSITION'; end if;
 return 'UNSENT_RESERVATION_EXPIRED';
end;
$$;
revoke all on function public.vc_live_expire_unclaimed_reservation(
 uuid,text) from public,anon,authenticated;
grant execute on function public.vc_live_expire_unclaimed_reservation(
 uuid,text) to service_role;
