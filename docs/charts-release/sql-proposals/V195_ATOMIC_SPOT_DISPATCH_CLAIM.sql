-- V195 spot dispatch permission / pause linearization. Charts LABS2 ONLY.
-- REVIEWED SOURCE - this version may be applied to isolated VETO Charts only.
-- Preconditions: v193 exchange schema and v194 atomic observation installed.
-- Claims are durable BEFORE HTTP POST. They do NOT stop an already in-flight POST.
-- Never change VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false here.
begin;
alter table public.vc_live_order_intents drop constraint vc_live_order_intents_state_check;
alter table public.vc_live_order_intents add constraint vc_live_order_intents_state_check
 check(state in ('RESERVED','DISPATCHING','ACKNOWLEDGED','REJECTED',
 'UNKNOWN','OPEN','PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED',
 'FILLED','CANCELLED'));

create or replace function public.vc_live_claim_spot_dispatch(
 p_owner_id uuid,
 p_account_id uuid,
 p_client_order_id text,
 p_credential_fingerprint text
) returns text
language plpgsql security invoker set search_path=''
as $$
declare
 a public.vc_live_exchange_accounts%rowtype;
 o public.vc_live_order_intents%rowtype;
begin
 if p_owner_id is null or p_account_id is null or
    p_client_order_id is null or p_credential_fingerprint is null or
    p_client_order_id !~ '^veto_[A-Za-z0-9_-]{8,24}$' or
    length(p_credential_fingerprint)<>64
 then return 'INVALID_DISPATCH'; end if;

 -- A pause/revoke UPDATE locks the exact same account row. Whichever transaction
 -- takes the account lock first determines dispatch eligibility.
 select * into a from public.vc_live_exchange_accounts
 where id=p_account_id and owner_id=p_owner_id for update;
 if not found then return 'ACCOUNT_MISSING'; end if;
 if not ((a.mode='testnet' and a.status='TESTNET_ACTIVE') or
         (a.mode='live' and a.status='LIVE_APPROVED'))
 then return 'ACCOUNT_PAUSED_OR_NOT_APPROVED'; end if;
 if a.credential_fingerprint<>p_credential_fingerprint or
    a.encrypted_credentials is null
 then return 'EXCHANGE_KEY_CHANGED'; end if;

 select * into o from public.vc_live_order_intents
 where owner_id=p_owner_id and account_id=p_account_id and
 client_order_id=p_client_order_id for update;
 if not found then return 'ORDER_NOT_FOUND'; end if;
 if o.state<>'RESERVED' then return 'ORDER_ALREADY_DISPATCHED_OR_TERMINAL'; end if;
 if o.venue<>a.venue or o.mode<>a.mode then return 'ORDER_ACCOUNT_MISMATCH'; end if;

 update public.vc_live_order_intents
 set state='DISPATCHING',updated_at=clock_timestamp()
 where id=o.id;
 return 'CLAIMED';
end;
$$;

revoke all on function public.vc_live_claim_spot_dispatch(
 uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.vc_live_claim_spot_dispatch(
 uuid,uuid,text,text) to service_role;

-- V194 update to allow ACK/REJECTED directly after DISPATCHING.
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
    prior.state not in ('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED')
 then return 'ACK_REGRESSION'; end if;
 if p_state='REJECTED' and prior.state not in
    ('RESERVED','DISPATCHING','UNKNOWN','ACKNOWLEDGED','OPEN')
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
