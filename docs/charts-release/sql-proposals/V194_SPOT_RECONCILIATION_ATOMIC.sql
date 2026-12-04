-- VETO Charts V194 · LABS2 owner-only order reconciliation hardening.
-- APPLIED 2026-11-15 via Supabase migration veto_charts_v194_atomic_order_observation.
-- Target ONLY LABS2 Charts (zomtqhwbkzvgbaxfzxvs); NEVER institutional VETO.
-- Previously installed V193 exchange tables required. Do not auto-reapply.
-- This migration does not enable real-money trading or touch institutional VETO.
-- No client grants. Do not apply to any other project.
begin;

alter table public.vc_live_order_intents
 drop constraint if exists vc_live_order_intents_state_check;
alter table public.vc_live_order_intents
 add constraint vc_live_order_intents_state_check
 check(state in ('RESERVED','ACKNOWLEDGED','REJECTED','UNKNOWN','OPEN',
   'PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED','FILLED','CANCELLED'));

-- Apply one exchange observation atomically and only if it does not regress an
-- already-terminal state, lower cumulative fills or swap the exchange order ID.
create or replace function public.vc_live_apply_order_observation(
 p_owner_id uuid,
 p_client_order_id text,
 p_state text,
 p_exchange_order_id text default null,
 p_executed_quantity numeric default null
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 prior public.vc_live_order_intents%rowtype;
 terminal boolean;
begin
 if p_owner_id is null or p_state is null or
    p_client_order_id is null or
    p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$' or
    p_state not in ('REJECTED','UNKNOWN','ACKNOWLEDGED','OPEN',
                    'PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED',
                    'FILLED','CANCELLED')
 then return 'INVALID_OBSERVATION'; end if;

 select * into prior
 from public.vc_live_order_intents
 where owner_id=p_owner_id and client_order_id=p_client_order_id
 for update;
 if not found then return 'ORDER_NOT_FOUND'; end if;
 if prior.state in ('FILLED','PARTIALLY_FILLED_CANCELLED','CANCELLED','REJECTED')
 then return 'ALREADY_TERMINAL'; end if;

 -- No provider result is permitted to invent negative or excess fills.
 if p_executed_quantity is not null and
    (p_executed_quantity<0 or p_executed_quantity>prior.quantity)
 then return 'INVALID_EXECUTED_QUANTITY'; end if;
 if prior.executed_quantity is not null and
    p_executed_quantity is not null and
    p_executed_quantity<prior.executed_quantity
 then return 'FILL_REGRESSION'; end if;
 if p_exchange_order_id is not null and
    (length(p_exchange_order_id)>128 or p_exchange_order_id='' or
     (prior.exchange_order_id is not null and
      prior.exchange_order_id<>p_exchange_order_id))
 then return 'EXCHANGE_ORDER_ID_MISMATCH'; end if;

 -- Terminal outcomes cannot be asserted without a provider fill quantity.
 if p_state='FILLED' and
    (p_executed_quantity is null or p_executed_quantity<=0)
 then return 'MISSING_FILL_QUANTITY'; end if;
 if p_state='FILLED' and p_executed_quantity<>prior.quantity
 then return 'FILL_QUANTITY_MISMATCH'; end if;
 if p_state in ('PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED') and
    (p_executed_quantity is null or p_executed_quantity<=0)
 then return 'MISSING_PARTIAL_FILL'; end if;
 if p_state='PARTIALLY_FILLED_CANCELLED' and
    p_executed_quantity>=prior.quantity
 then return 'PARTIAL_TERMINAL_QUANTITY_MISMATCH'; end if;
 if p_state in ('REJECTED','CANCELLED') and
    coalesce(p_executed_quantity,prior.executed_quantity,0)>0
 then return 'TERMINAL_FILL_CONFLICT'; end if;

 -- Internal pre-submit rejection is allowed only while an order has not
 -- progressed to exchange ACK/OPEN; exchange-owned REJECTED after ACK can
 -- still be recorded if no fills have ever been observed.
 if p_state='ACKNOWLEDGED' and
    prior.state not in ('RESERVED','UNKNOWN','ACKNOWLEDGED')
 then return 'ACK_REGRESSION'; end if;
 if p_state='REJECTED' and prior.state not in
    ('RESERVED','UNKNOWN','ACKNOWLEDGED','OPEN')
 then return 'REJECTED_REGRESSION'; end if;
 if p_state='UNKNOWN' and prior.state in ('OPEN','PARTIALLY_FILLED')
 then return 'UNKNOWN_REGRESSION'; end if;
 if p_state='OPEN' and prior.state='PARTIALLY_FILLED'
 then return 'OPEN_REGRESSION'; end if;

 update public.vc_live_order_intents
 set state=p_state,
     exchange_order_id=coalesce(p_exchange_order_id,exchange_order_id),
     executed_quantity=coalesce(p_executed_quantity,executed_quantity),
     updated_at=clock_timestamp()
 where id=prior.id;
 return 'UPDATED';
end;
$$;

revoke all on function public.vc_live_apply_order_observation(
 uuid,text,text,text,numeric) from public,anon,authenticated;
grant execute on function public.vc_live_apply_order_observation(
 uuid,text,text,text,numeric) to service_role;

commit;
