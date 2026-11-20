-- Distinguish an unsent HELIX decision from an ambiguous exchange order.
begin;

create table vc_live_internal.helix_spot_closed_decisions (
 account_id uuid not null references public.vc_live_exchange_accounts(id),
 decision_id uuid not null,
 closed_at timestamptz not null default clock_timestamp(),
 primary key (account_id, decision_id)
);
alter table vc_live_internal.helix_spot_closed_decisions enable row level security;
revoke all on vc_live_internal.helix_spot_closed_decisions from public,anon,authenticated,service_role;

create function vc_live_internal.reject_closed_helix_spot_decision()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.automation_mandate_id is null then return new; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||new.owner_id::text));
 if exists(select 1 from vc_live_internal.helix_spot_closed_decisions
     where account_id=new.account_id and decision_id=new.decision_id) then
  return null;
 end if;
 return new;
end;
$$;
revoke all on function vc_live_internal.reject_closed_helix_spot_decision() from public,anon,authenticated,service_role;
create trigger vc_helix_spot_closed_decision_guard
 before insert on vc_live_internal.spot_pilot_approvals
 for each row execute function vc_live_internal.reject_closed_helix_spot_decision();

create function vc_live_internal.recover_helix_spot_decision(
 p_account_id uuid,p_decision_id uuid,p_observed_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 owner uuid;
 target jsonb;
begin
 if p_decision_id is null or p_observed_at is null or not isfinite(p_observed_at)
    or p_observed_at > clock_timestamp()-interval '60 seconds' then return null; end if;
 select owner_id into owner from public.vc_live_exchange_accounts
  where id=p_account_id and venue='binance' and mode='live';
 if not found then return null; end if;
 -- Same lock as authorization and reservation. Recheck the ledger after it
 -- is acquired so a committed or concurrently reserved order is never lost.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('vc_live:'||owner::text));
 target := vc_live_internal.helix_spot_reconciliation_target(p_account_id,p_decision_id);
 if target is not null then return target || '{"outcome":"ORDER"}'::jsonb; end if;

 if not exists(select 1 from vc_live_internal.spot_automation_mandates
   where account_id=p_account_id and owner_id=owner and product='helix')
   or exists(select 1 from public.vc_live_order_intents
     where account_id=p_account_id and owner_id=owner and decision_id=p_decision_id)
   or exists(select 1 from vc_live_internal.spot_pilot_approvals
     where account_id=p_account_id and owner_id=owner and decision_id=p_decision_id
     and expires_at>clock_timestamp()) then return null;
 end if;
 insert into vc_live_internal.helix_spot_closed_decisions(account_id,decision_id)
  values(p_account_id,p_decision_id) on conflict do nothing;
 return '{"outcome":"NEVER_RESERVED"}'::jsonb;
end;
$$;

create function public.vc_helix_spot_recover_decision(
 p_account_id uuid,p_decision_id uuid,p_observed_at timestamptz
) returns jsonb language sql security invoker set search_path='' as $$
 select vc_live_internal.recover_helix_spot_decision($1,$2,$3)
$$;
revoke all on function vc_live_internal.recover_helix_spot_decision(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
revoke all on function public.vc_helix_spot_recover_decision(uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function vc_live_internal.recover_helix_spot_decision(uuid,uuid,timestamptz) to service_role;
grant execute on function public.vc_helix_spot_recover_decision(uuid,uuid,timestamptz) to service_role;
commit;
