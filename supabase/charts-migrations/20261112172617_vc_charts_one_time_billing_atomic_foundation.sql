-- VETO Charts billing 01 / schema and atomic state machine
-- TARGET: LABS2 project zomtqhwbkzvgbaxfzxvs, NEVER institutional DB.
-- Requires Supabase Postgres 15+. Apply on Charts only after review.
begin;

create table if not exists public.vc_billing_orders (
  order_id text primary key check (
    order_id ~ '^vc_(plus|pro|research)_(monthly|annual)_[0-9a-f-]{36}$'
  ),
  user_id uuid not null references auth.users(id) on delete restrict,
  plan_code text not null check (plan_code in ('PLUS','PRO','RESEARCH')),
  billing_cycle text not null check (billing_cycle in ('monthly','annual')),
  price_usd_cents integer not null,
  constraint vc_billing_exact_catalogue_price check (
    (plan_code='PLUS' and ((billing_cycle='monthly' and price_usd_cents=1900)
       or (billing_cycle='annual' and price_usd_cents=19000)))
    or (plan_code='PRO' and ((billing_cycle='monthly' and price_usd_cents=4900)
       or (billing_cycle='annual' and price_usd_cents=49000)))
    or (plan_code='RESEARCH' and ((billing_cycle='monthly' and price_usd_cents=19900)
       or (billing_cycle='annual' and price_usd_cents=199000)))
  ),
  price_currency text not null default 'usd' check (price_currency='usd'),
  pay_currency text not null check (pay_currency in ('usdttrc20','usdterc20','usdc','btc','eth')),
  provider text not null default 'NOWPAYMENTS' check (provider='NOWPAYMENTS'),
  provider_payment_id text unique check (provider_payment_id is null or provider_payment_id ~ '^[0-9]{1,32}$'),
  pay_address text,
  pay_amount text,
  pay_extra_id text,
  status text not null default 'created' check (
    status in ('created','waiting','confirming','confirmed','sending','partially_paid','finished','failed','expired','refunded')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  last_reconciled_at timestamptz,
  constraint vc_billing_order_paid_ts check (status <> 'finished' or completed_at is not null)
);
create index if not exists vc_billing_owner_orders_idx on public.vc_billing_orders(user_id,created_at desc);
create unique index if not exists vc_billing_one_open_order_per_owner
  on public.vc_billing_orders(user_id)
  where status in ('created','waiting','confirming','confirmed','sending','partially_paid');

create table if not exists public.vc_billing_memberships (
  user_id uuid primary key references auth.users(id) on delete restrict,
  plan_code text not null check (plan_code in ('PLUS','PRO','RESEARCH')),
  billing_cycle text not null check (billing_cycle in ('monthly','annual')),
  status text not null check (status in ('active','cancel_at_period_end','revoked')),
  source_order_id text not null unique references public.vc_billing_orders(order_id) on delete restrict,
  active_from timestamptz not null,
  active_until timestamptz not null,
  cancelled_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint vc_billing_dates check (active_until>active_from)
);
create table if not exists public.vc_billing_events (
  id bigint generated always as identity primary key,
  order_id text not null references public.vc_billing_orders(order_id) on delete restrict,
  provider_payment_id text not null,
  state text not null check (
    state in ('waiting','confirming','confirmed','sending','partially_paid','finished','failed','expired','refunded')
  ),
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  received_at timestamptz not null default now(),
  unique(order_id,payload_sha256)
);
create table if not exists public.vc_billing_notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  order_id text not null references public.vc_billing_orders(order_id) on delete restrict,
  kind text not null check (kind in ('payment_confirmed','payment_refunded')),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(user_id,order_id,kind)
);
create table if not exists public.vc_billing_founding_seats (
  seat_number smallint primary key check (seat_number between 1 and 100),
  user_id uuid not null unique references auth.users(id) on delete restrict,
  source_order_id text not null unique references public.vc_billing_orders(order_id) on delete restrict,
  assigned_at timestamptz not null default now(),
  special_price_until timestamptz not null
);
-- Founding reservations/checkout are intentionally not exposed yet. No user
-- should be billed a special founding price until a reservation protocol
-- prevents selling the same limited spot twice.

alter table public.vc_billing_orders enable row level security;
alter table public.vc_billing_memberships enable row level security;
alter table public.vc_billing_events enable row level security;
alter table public.vc_billing_notifications enable row level security;
alter table public.vc_billing_founding_seats enable row level security;

revoke all on table public.vc_billing_orders from public, anon, authenticated;
revoke all on table public.vc_billing_memberships from public, anon, authenticated;
revoke all on table public.vc_billing_events from public, anon, authenticated;
revoke all on table public.vc_billing_notifications from public, anon, authenticated;
revoke all on table public.vc_billing_founding_seats from public, anon, authenticated;
grant select on public.vc_billing_orders to authenticated;
grant select on public.vc_billing_memberships to authenticated;
grant select on public.vc_billing_notifications to authenticated;
grant select,insert,update,delete on public.vc_billing_orders to service_role;
grant select,insert,update,delete on public.vc_billing_memberships to service_role;
grant select,insert,update,delete on public.vc_billing_events to service_role;
grant select,insert,update,delete on public.vc_billing_notifications to service_role;
grant select,insert,update,delete on public.vc_billing_founding_seats to service_role;
revoke all on sequence public.vc_billing_events_id_seq from public,anon,authenticated;
revoke all on sequence public.vc_billing_notifications_id_seq from public,anon,authenticated;
grant usage,select on sequence public.vc_billing_events_id_seq to service_role;
grant usage,select on sequence public.vc_billing_notifications_id_seq to service_role;

drop policy if exists vc_billing_orders_owner_select on public.vc_billing_orders;
create policy vc_billing_orders_owner_select on public.vc_billing_orders for select to authenticated
  using ((select auth.uid())=user_id);
drop policy if exists vc_billing_memberships_owner_select on public.vc_billing_memberships;
create policy vc_billing_memberships_owner_select on public.vc_billing_memberships for select to authenticated
  using ((select auth.uid())=user_id);
drop policy if exists vc_billing_notifications_owner_select on public.vc_billing_notifications;
create policy vc_billing_notifications_owner_select on public.vc_billing_notifications for select to authenticated
  using ((select auth.uid())=user_id);

-- Callable only with service_role; transactionally locks the order and owner.
-- The server MUST verify signed IPN AND fetch the provider's receipt and
-- check order, amount, currency, payment ID and state before calling.
create or replace function public.vc_billing_commit_verified_payment(
  p_order_id text,p_payment_id text,p_state text,p_digest text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  o public.vc_billing_orders%rowtype;
  m public.vc_billing_memberships%rowtype;
  from_at timestamptz;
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

  insert into public.vc_billing_events(order_id,provider_payment_id,state,payload_sha256)
    values(o.order_id,p_payment_id,p_state,p_digest) on conflict do nothing;

  if p_state='finished' and o.status<>'finished' then
    -- Stable Gregorian calendar month/year, as agreed by the one-off purchase.
    select * into m from public.vc_billing_memberships where user_id=o.user_id for update;
    if found and m.active_until>now() and m.plan_code<>o.plan_code then
      raise exception 'ACTIVE_PLAN_MISMATCH';
    end if;
    from_at:=greatest(now(),coalesce(m.active_until,now()));
    until_at:=from_at + (case when o.billing_cycle='annual'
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
       case when o.plan_code in ('PRO','RESEARCH') then 'PRO' else 'FREE' end,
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
    update public.vc_billing_memberships set status='revoked',active_until=now(),updated_at=now()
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

-- Atomic 45-second throttle on manual reconciliation. No provider callback is
-- trusted without separate server-to-server verification.
create or replace function public.vc_billing_claim_reconcile(p_order_id text)
returns boolean
language plpgsql security invoker set search_path=''
as $$
declare updated integer;
begin
  update public.vc_billing_orders
  set last_reconciled_at=now(),updated_at=now()
  where order_id=p_order_id and provider_payment_id is not null
    and status not in ('finished','failed','expired','refunded')
    and (last_reconciled_at is null or last_reconciled_at<now()-interval '45 seconds');
  get diagnostics updated=row_count;
  return updated=1;
end
$$;
revoke all on function public.vc_billing_claim_reconcile(text) from public,anon,authenticated;
grant execute on function public.vc_billing_claim_reconcile(text) to service_role;
commit;
