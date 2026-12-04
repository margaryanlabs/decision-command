-- Read-only locator for a HELIX decision. An exchange acknowledgment is not a fill.
begin;

create or replace function vc_live_internal.helix_spot_reconciliation_target(
 p_account_id uuid,p_decision_id uuid
) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('ownerId',p.owner_id,'clientOrderId',o.client_order_id)
 from vc_live_internal.spot_pilot_approvals p
 join vc_live_internal.spot_automation_mandates m
   on m.id=p.automation_mandate_id and m.owner_id=p.owner_id and m.account_id=p.account_id
 join public.vc_live_order_intents o
   on o.spot_pilot_approval_id=p.id and o.owner_id=p.owner_id and o.account_id=p.account_id
   and o.decision_id=p.decision_id and o.client_order_id=p.client_order_id
 where p.account_id=p_account_id and p.decision_id=p_decision_id
   and m.product='helix' and o.mode='live' and o.venue='binance'
 limit 1
$$;

create or replace function public.vc_helix_spot_reconciliation_target(
 p_account_id uuid,p_decision_id uuid
) returns jsonb language sql stable security invoker set search_path='' as $$
 select vc_live_internal.helix_spot_reconciliation_target(p_account_id,p_decision_id)
$$;

revoke all on function vc_live_internal.helix_spot_reconciliation_target(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.vc_helix_spot_reconciliation_target(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function vc_live_internal.helix_spot_reconciliation_target(uuid,uuid) to service_role;
grant execute on function public.vc_helix_spot_reconciliation_target(uuid,uuid) to service_role;
commit;
