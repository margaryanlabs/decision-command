-- VETO Charts LABS2 only. Apply with the separately reviewed HELIX billing
-- catalogue migration. This migration does not enable the payment gateway.
begin;

create schema if not exists vc_helix_commerce;
revoke all on schema vc_helix_commerce from public, anon, authenticated, service_role;

create table vc_helix_commerce.launch_lock (
  id boolean primary key default true check (id),
  last_reservation_at timestamptz
);
insert into vc_helix_commerce.launch_lock (id) values (true);
revoke all on table vc_helix_commerce.launch_lock from public, anon, authenticated, service_role;

create index vc_billing_helix_seat_owners
  on public.vc_billing_orders (user_id)
  where plan_code = 'HELIX' and (
    completed_at is not null
    or status in ('created','waiting','confirming','confirmed','sending','partially_paid')
  );

create function vc_helix_commerce.reserve_launch_seat()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (old.plan_code <> new.plan_code or old.user_id <> new.user_id) then
    raise exception using errcode = 'P0001', message = 'HELIX_ORDER_IDENTITY_IMMUTABLE';
  end if;

  -- Serialize seat reservations. Updating the row also forces concurrent
  -- repeatable-read transactions with older snapshots to retry.
  update vc_helix_commerce.launch_lock set last_reservation_at = clock_timestamp() where id;
  if not found then
    raise exception using errcode = 'P0001', message = 'HELIX_SEAT_RESERVATION_UNAVAILABLE';
  end if;

  -- Renewals share the same seat. A settled seat remains counted after a
  -- refund. An unpaid terminal order has no allocation.
  if exists (
    select 1 from public.vc_billing_orders where plan_code = 'HELIX' and user_id = new.user_id
      and (completed_at is not null or status in ('created','waiting','confirming','confirmed','sending','partially_paid'))
  ) then
    return new;
  end if;

  if (
    select count(distinct user_id) from public.vc_billing_orders where plan_code = 'HELIX'
      and (completed_at is not null or status in ('created','waiting','confirming','confirmed','sending','partially_paid'))
  ) >= 500 then
    raise exception using errcode = 'P0001', message = 'HELIX_COHORT_FULL';
  end if;

  return new;
end
$$;

create trigger vc_billing_helix_launch_seat_insert
before insert on public.vc_billing_orders for each row
when (new.plan_code = 'HELIX' and (
  new.completed_at is not null
  or new.status in ('created','waiting','confirming','confirmed','sending','partially_paid')
))
execute function vc_helix_commerce.reserve_launch_seat();

create trigger vc_billing_helix_launch_seat_update
before update of plan_code, user_id, status, completed_at on public.vc_billing_orders for each row
when (
  ((old.plan_code = 'HELIX' or new.plan_code = 'HELIX') and
    (old.plan_code is distinct from new.plan_code or old.user_id is distinct from new.user_id))
  or (new.plan_code = 'HELIX' and old.completed_at is null
    and old.status not in ('created','waiting','confirming','confirmed','sending','partially_paid')
    and (new.completed_at is not null
      or new.status in ('created','waiting','confirming','confirmed','sending','partially_paid')))
)
execute function vc_helix_commerce.reserve_launch_seat();

revoke all on function vc_helix_commerce.reserve_launch_seat() from public, anon, authenticated, service_role;

commit;
