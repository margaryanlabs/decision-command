-- Charts exchange storage. Reset per-table grants inherited from Supabase
-- defaults. The service can reserve, reconcile and revoke credentials via
-- updates. Removal of the ledger and incident history is an operator action.
begin;

revoke all privileges on table
 public.vc_live_exchange_accounts,
 public.vc_live_order_intents,
 public.vc_live_exchange_incidents,
 public.vc_live_request_limits
 from public, anon, authenticated, service_role;

grant select, insert, update on table
 public.vc_live_exchange_accounts,
 public.vc_live_order_intents,
 public.vc_live_exchange_incidents,
 public.vc_live_request_limits
 to service_role;

commit;
