-- VETO Charts LABS2. Report only whether the HELIX catalogue and seat
-- reservation are installed. The application still controls launch.
begin;

create function public.vc_billing_helix_checkout_ready()
returns boolean language sql stable security invoker set search_path = '' as $$
  select
    (select count(*) = 2
      from pg_catalog.pg_trigger as t
      join pg_catalog.pg_proc as p on p.oid = t.tgfoid
      join pg_catalog.pg_namespace as n on n.oid = p.pronamespace
     where t.tgrelid = 'public.vc_billing_orders'::regclass
       and t.tgname in ('vc_billing_helix_launch_seat_insert', 'vc_billing_helix_launch_seat_update')
       and t.tgenabled in ('O', 'A')
       and n.nspname = 'vc_helix_commerce'
       and p.proname = 'reserve_launch_seat')
    and (select count(*) = 3 from pg_catalog.pg_constraint as c
     where c.convalidated and
       ((c.conrelid = 'public.vc_billing_orders'::regclass
         and c.conname = 'vc_billing_exact_catalogue_price'
         and position('14900' in pg_catalog.pg_get_constraintdef(c.oid)) > 0)
        or (c.conrelid = 'public.vc_billing_orders'::regclass
            and c.conname = 'vc_billing_orders_plan_code_check')
        or (c.conrelid = 'public.vc_billing_memberships'::regclass
            and c.conname = 'vc_billing_memberships_plan_code_check'))
       and position('HELIX' in pg_catalog.pg_get_constraintdef(c.oid)) > 0);
$$;

revoke all on function public.vc_billing_helix_checkout_ready() from public, anon, authenticated;
grant execute on function public.vc_billing_helix_checkout_ready() to service_role;

commit;
