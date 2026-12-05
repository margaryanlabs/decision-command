-- PROPOSED ONLY after UHI_009I18 on disposable QA database.
-- Review actual Charts schema, writers, permissions and lock order before
-- any migration. No wallet grant, merchant checkout, or eligibility change.
begin;

-- Block concurrent Charts writers while establishing the historical registry.
-- Never deploy this lock to production without separate migration approval.
lock table public.vc_billing_orders in share row exclusive mode;
create table uhi_private.merchant_payment_bindings (
 provider text not null check(provider='NOWPAYMENTS'),
 payment_id text not null check(payment_id ~ '^[1-9][0-9]{0,31}$'),
 product text not null check(product in ('CHARTS','UHI_PACK')),
 order_id text not null check(char_length(order_id) between 1 and 200),
 actor uuid not null check(actor<>'00000000-0000-0000-0000-000000000000'::uuid),
 created_at timestamptz not null default clock_timestamp(),
 primary key(provider,payment_id),
 unique(product,order_id),
 unique(provider,payment_id,product,order_id,actor)
);
alter table uhi_private.merchant_payment_bindings enable row level security;
revoke all on uhi_private.merchant_payment_bindings from public,anon,authenticated,service_role;

-- Append-only identity: conflicting historic data aborts the entire migration.
insert into uhi_private.merchant_payment_bindings(provider,payment_id,product,order_id,actor)
select 'NOWPAYMENTS',provider_payment_id::text,'CHARTS',order_id,user_id
from public.vc_billing_orders
where provider='NOWPAYMENTS' and provider_payment_id is not null;

create function uhi_private.bind_merchant_payment(p_payment text,p_product text,p_order text,p_actor uuid)
returns void language plpgsql security definer set search_path='' as $bind$
begin
 if p_payment is null or p_payment !~ '^[1-9][0-9]{0,31}$'
 or p_product is null or p_product not in ('CHARTS','UHI_PACK')
 or p_order is null or char_length(p_order) not between 1 and 200 or p_actor is null
 or p_actor='00000000-0000-0000-0000-000000000000'::uuid then
  raise exception 'INVALID_MERCHANT_BINDING';
 end if;
 -- Unique constraints serialize cross-product contention. No overwrite,
 -- transfer, or rebind. A conflicting product/order insert fails closed.
 insert into uhi_private.merchant_payment_bindings(provider,payment_id,product,order_id,actor)
 values('NOWPAYMENTS',p_payment,p_product,p_order,p_actor)
 on conflict do nothing;
 if not exists(select 1 from uhi_private.merchant_payment_bindings b
   where b.provider='NOWPAYMENTS' and b.payment_id=p_payment and b.product=p_product
   and b.order_id=p_order and b.actor=p_actor) then
  raise exception 'MERCHANT_BINDING_CONFLICT';
 end if;
end $bind$;
revoke all on function uhi_private.bind_merchant_payment(text,text,text,uuid)
from public,anon,authenticated,service_role;

-- Charts binding is recorded on the same transaction as its existing order
-- write, not via a separate preflight read susceptible to cross-product races.
create function uhi_private.capture_charts_payment_binding()
returns trigger language plpgsql security definer set search_path='' as $charts$
begin
 if tg_op='UPDATE' then
  if old.provider='NOWPAYMENTS' and old.provider_payment_id is not null
   and (new.provider is distinct from old.provider
    or new.provider_payment_id is distinct from old.provider_payment_id
    or new.order_id is distinct from old.order_id
    or new.user_id is distinct from old.user_id) then
   raise exception 'IMMUTABLE_CHARTS_PAYMENT_BINDING';
  end if;
 end if;
 if new.provider='NOWPAYMENTS' and new.provider_payment_id is not null then
  perform uhi_private.bind_merchant_payment(new.provider_payment_id::text,'CHARTS',new.order_id,new.user_id);
 end if;
 return new;
end $charts$;
revoke all on function uhi_private.capture_charts_payment_binding()
from public,anon,authenticated,service_role;
create trigger uhi_capture_charts_payment_binding
before insert or update of provider,provider_payment_id,order_id,user_id
on public.vc_billing_orders for each row execute function uhi_private.capture_charts_payment_binding();

-- Persist the immutable, server-created pack quote. No consumer write access,
-- no checkout RPC and no ability to spend purchased credits in this stage.
create table uhi_private.pack_orders (
 order_id text primary key,
 actor uuid not null references auth.users(id),
 provider text not null default 'NOWPAYMENTS' check(provider='NOWPAYMENTS'),
 product text not null default 'UHI_PACK' check(product='UHI_PACK'),
 payment_id text not null check(payment_id ~ '^[1-9][0-9]{0,31}$'),
 credits integer not null check(credits in (1000,5000,10000,25000)),
 price_cents integer not null,
 policy_revision text not null check(policy_revision='uhi-pack-20261204-v1'),
 pay_currency text not null check(pay_currency in ('usdttrc20','usdterc20','btc','eth')),
 -- Unconstrained numeric plus exact integer check avoids typmod rounding.
 quote_units numeric not null check(quote_units>0 and quote_units<1e50::numeric and quote_units=trunc(quote_units)),
 created_at timestamptz not null default clock_timestamp(),
 foreign key(provider,payment_id,product,order_id,actor)
 references uhi_private.merchant_payment_bindings(provider,payment_id,product,order_id,actor),
 check(order_id ~ ('^uhi_pack_'||credits::text||'_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')),
 check(price_cents=case credits when 1000 then 399 when 5000 then 1500
  when 10000 then 2900 when 25000 then 6900 else -1 end)
);
alter table uhi_private.pack_orders enable row level security;
revoke all on uhi_private.pack_orders from public,anon,authenticated,service_role;

create function uhi_private.capture_pack_payment_binding()
returns trigger language plpgsql security definer set search_path='' as $pack$
begin
 if tg_op<>'INSERT' then raise exception 'IMMUTABLE_PACK_QUOTE'; end if;
 perform uhi_private.bind_merchant_payment(new.payment_id,'UHI_PACK',new.order_id,new.actor);
 return new;
end $pack$;
revoke all on function uhi_private.capture_pack_payment_binding()
from public,anon,authenticated,service_role;
create trigger uhi_capture_pack_payment_binding
before insert or update or delete on uhi_private.pack_orders
for each row execute function uhi_private.capture_pack_payment_binding();

-- No new execute grants. Pack order creation and terminal lifecycle settlement
-- require approved, narrow server entrypoints and actual merchant evidence.
-- Deleting a Charts row does not release its binding for another product.
commit;
