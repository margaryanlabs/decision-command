-- REVIEW-ONLY V207. Charts LABS2 project only, NEVER VETO Intelligence.
-- Do NOT run against production until compared to live pg_get_functiondef,
-- two-owner Auth/RLS QA, same-SHA checkout receipt QA and manual sign-off.
-- Maintains all existing billing rows; no money is charged by this SQL.
begin;
do $$
begin
 if to_regclass('public.vc_billing_orders') is null or
    to_regclass('public.vc_billing_memberships') is null or
    to_regclass('public.vc_entitlements') is null then
  raise exception 'V207_BASE_CHARTS_BILLING_SCHEMA_NOT_PRESENT';
 end if;
 if (select count(*) from pg_constraint where
    (conrelid='public.vc_billing_orders'::regclass and conname in
      ('vc_billing_orders_order_id_check','vc_billing_orders_plan_code_check','vc_billing_exact_catalogue_price'))
    or (conrelid='public.vc_billing_memberships'::regclass and
      conname='vc_billing_memberships_plan_code_check')) <> 4 then
  raise exception 'V207_BILLING_CONSTRAINT_LAYOUT_DIFFERS_REVIEW_REQUIRED';
 end if;
 -- Prevent this reviewed baseline from overwriting any later settlement fix.
 -- Digest measured from the READ-ONLY Charts LABS2 pg_get_functiondef on 2026-11-16.
 if md5(pg_get_functiondef(
   'public.vc_billing_commit_verified_payment(text,text,text,text)'::regprocedure
 )) not in ('26d49d64eb5ac265328c2767273642bb','dd440c365e92ef71f4a41fbc7dd80804') then
   raise exception 'V207_EXISTING_SETTLEMENT_FUNCTION_DRIFT_REVIEW_REQUIRED';
 end if;
end $$;
alter table public.vc_billing_orders
 drop constraint vc_billing_orders_order_id_check,
 drop constraint vc_billing_orders_plan_code_check,
 drop constraint vc_billing_exact_catalogue_price;
alter table public.vc_billing_orders
 add constraint vc_billing_orders_order_id_check check (
  order_id ~ '^vc_((plus|pro|research)_(monthly|annual)|helix_monthly)_[0-9a-f-]{36}$'),
 add constraint vc_billing_orders_plan_code_check check (plan_code in ('PLUS','PRO','RESEARCH','HELIX')),
 add constraint vc_billing_exact_catalogue_price check (
  (plan_code='PLUS' and ((billing_cycle='monthly' and price_usd_cents=1900)
      or (billing_cycle='annual' and price_usd_cents=19000)))
  or (plan_code='PRO' and ((billing_cycle='monthly' and price_usd_cents=4900)
      or (billing_cycle='annual' and price_usd_cents=49000)))
  or (plan_code='RESEARCH' and ((billing_cycle='monthly' and price_usd_cents=19900)
      or (billing_cycle='annual' and price_usd_cents=199000)))
  or (plan_code='HELIX' and billing_cycle='monthly' and price_usd_cents=14900)
 );
alter table public.vc_billing_memberships
 drop constraint vc_billing_memberships_plan_code_check;
alter table public.vc_billing_memberships
 add constraint vc_billing_memberships_plan_code_check
 check (plan_code in ('PLUS','PRO','RESEARCH','HELIX'));
-- The existing exactly-once member settlement function must preserve all
-- its checks, owner lock and refund behavior. This code is the reviewed
-- baseline copied from V202 billing SQL with HELIX -> PRO legacy mirror:
create or replace function public.vc_billing_commit_verified_payment(
  p_order_id text,p_payment_id text,p_state text,p_digest text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  o public.vc_billing_orders%rowtype;
  m public.vc_billing_memberships%rowtype;
  from_at timestamptz;
  extension_starts_at timestamptz;
  until_at timestamptz;
  activated boolean := false;
  revoked boolean := false;
begin
  if p_state not in ('waiting','confirming','confirmed','sending','partially_paid','finished','failed','expired','refunded')
     or p_digest !~ '^[a-f0-9]{64}$' then
    raise exception 'INVALID_VERIFIED_PROVIDER_STATE';
  end if;
  select * into o from public.vc_billing_orders where order_id=p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.provider_payment_id is null or o.provider_payment_id<>p_payment_id then
    raise exception 'PAYMENT_BINDING_MISMATCH';
  end if;
  if o.status in ('failed','expired','refunded') and o.status<>p_state then
    raise exception 'ORDER_TERMINAL';
  end if;
  if o.status='finished' and p_state not in ('finished','refunded') then
    raise exception 'PAYMENT_STATE_REGRESSION';
  end if;
  if (o.status='confirmed' and p_state in ('created','waiting','confirming')) or
     (o.status='sending' and p_state in ('created','waiting','confirming','confirmed')) then
    raise exception 'PAYMENT_STATE_REGRESSION';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(o.user_id::text));
  insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
    values(o.order_id,p_payment_id,p_state,p_digest) on conflict do nothing;

  if p_state='finished' and o.status<>'finished' then
    -- Stable Gregorian calendar month/year, as agreed by the one-off purchase.
    select * into m from public.vc_billing_memberships where user_id=o.user_id for update;
    if found and m.status<>'revoked' and m.active_from<=now()
       and m.active_until>now() and m.plan_code<>o.plan_code then
      raise exception 'ACTIVE_PLAN_MISMATCH';
    end if;
    from_at:=now();
    extension_starts_at:=from_at;
    if m.status in ('active','cancel_at_period_end') and m.plan_code=o.plan_code and m.active_until>now() then
      from_at:=least(m.active_from,now());
      extension_starts_at:=m.active_until;
    end if;
    until_at:=extension_starts_at + (case when o.billing_cycle='annual'
      then interval '1 year' else interval '1 month' end);
    insert into public.vc_billing_memberships(
      user_id,plan_code,billing_cycle,status,source_order_id,active_from,active_until,cancelled_at,updated_at
    ) values(o.user_id,o.plan_code,o.billing_cycle,'active',o.order_id,from_at,until_at,null,now())
    on conflict(user_id) do update set plan_code=excluded.plan_code,
      billing_cycle=excluded.billing_cycle,status='active',source_order_id=excluded.source_order_id,
      active_from=excluded.active_from,active_until=excluded.active_until,
      cancelled_at=null,updated_at=now();
    -- Legacy Charts feature gates recognize only FREE/PRO. Never use the
    -- institutional entitlement table. PLUS remains FREE in legacy gates;
    -- billing_memberships is authoritative for precise PLUS/PRO/RESEARCH.
    insert into public.vc_entitlements(user_id,tier,active_until,updated_at)
      values(o.user_id,
       case when o.plan_code in ('PRO','RESEARCH','HELIX') then 'PRO' else 'FREE' end,
       until_at,now())
    on conflict(user_id) do update
      set tier=excluded.tier,active_until=excluded.active_until,updated_at=now();
    update public.vc_billing_orders set status='finished',completed_at=now(),updated_at=now()
      where order_id=o.order_id;
    insert into public.vc_billing_notifications(user_id,order_id,kind)
      values(o.user_id,o.order_id,'payment_confirmed') on conflict do nothing;
    activated:=true;
  elsif p_state='refunded' and o.status='finished' then
    update public.vc_billing_orders set status='refunded',updated_at=now() where order_id=o.order_id;
    update public.vc_billing_memberships set status='revoked',updated_at=now()
      where user_id=o.user_id and source_order_id=o.order_id;
    revoked:=found;
    if revoked then
      update public.vc_entitlements set tier='FREE',active_until=now(),updated_at=now()
        where user_id=o.user_id;
    end if;
    insert into public.vc_billing_notifications(user_id,order_id,kind)
      values(o.user_id,o.order_id,'payment_refunded') on conflict do nothing;
  elsif o.status<>p_state and o.status<>'finished' then
    update public.vc_billing_orders set status=p_state,updated_at=now()
      where order_id=o.order_id;
  end if;

  return jsonb_build_object('status',p_state,'activated',activated,'revoked',revoked);
end
$$;
revoke all on function public.vc_billing_commit_verified_payment(text,text,text,text) from public,anon,authenticated;
grant execute on function public.vc_billing_commit_verified_payment(text,text,text,text) to service_role;
commit;
