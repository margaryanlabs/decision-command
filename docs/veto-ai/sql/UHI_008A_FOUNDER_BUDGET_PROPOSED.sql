-- PROPOSED ONLY: after 004A, 004B, 005B on isolated consumer DB.
-- Service-role-only aggregate. No user IDs, prompts, order rows or mutation.
begin;
create function public.uhi_founder_budget_snapshot() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'enabled',b.enabled,'funded',b.funded_cap,'held',b.held,'spent',b.spent,
  'protectedReserve',b.protected_reserve,'welcomeCap',b.welcome_cap,
  'welcomeCommitted',b.welcome_committed,
  'heldCheck',coalesce((select sum(cap) from uhi_private.cost_holds where state='held'),0),
  'spentCheck',coalesce((select sum(actual) from uhi_private.cost_holds where state in ('settled','over_cap')),0),
  'uncertain',(select count(*) from uhi_private.dispatches where state in ('claimed','uncertain')))
 from uhi_private.company_budget b where b.singleton
$$;
revoke all on function public.uhi_founder_budget_snapshot() from public,anon,authenticated,service_role;
grant execute on function public.uhi_founder_budget_snapshot() to service_role;
commit;
