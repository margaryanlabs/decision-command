-- PROPOSED ONLY after 009I28. Not a production migration.
-- Owner-only settlement candidate. No merchant calls, checkout, public RPC,
-- purchased-lot spending eligibility, automatic budget top-up or refund payout.
begin;
create table uhi_private.pack_settlement_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 expiry_days integer check(expiry_days between 1 and 3650)
);
insert into uhi_private.pack_settlement_config(singleton) values(true);
create table uhi_private.pack_terminal_events (
 order_id text not null references uhi_private.pack_orders(order_id),
 state text not null check(state in ('finished','refunded')),
 evidence_sha256 text not null check(evidence_sha256 ~ '^[0-9a-f]{64}$'),
 paid_units numeric,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(order_id,state),
 check((state='finished' and paid_units is not null and paid_units>0
 and paid_units<1e50::numeric and paid_units=trunc(paid_units))
 or (state='refunded' and paid_units is null))
);
create table uhi_private.pack_grants (
 order_id text primary key references uhi_private.pack_orders(order_id),
 actor uuid not null,
 lot_id uuid not null,
 event_state text not null default 'finished' check(event_state='finished'),
 foreign key(order_id,event_state) references uhi_private.pack_terminal_events(order_id,state),
 foreign key(actor,lot_id) references uhi_private.lots(actor,lot_id),
 unique(actor,lot_id)
);
alter table uhi_private.pack_settlement_config enable row level security;
alter table uhi_private.pack_terminal_events enable row level security;
alter table uhi_private.pack_grants enable row level security;
revoke all on uhi_private.pack_settlement_config,uhi_private.pack_terminal_events,
 uhi_private.pack_grants from public,anon,authenticated,service_role;

-- Evidence arguments must come from independently verified signed notification
-- and merchant receipt. This routine does not authenticate merchant evidence.
-- Lock order: company -> policy -> immutable pack order -> actor -> wallet.
-- No service-role EXECUTE until actual trusted integration and acceptance.
create function uhi_private.apply_pack_terminal_evidence(
 p_actor uuid,p_order text,p_payment text,p_state text,p_digest text,
 p_credits integer,p_price integer,p_revision text,p_currency text,
 p_quote numeric,p_paid numeric) returns text
language plpgsql security definer set search_path='' as $settle$
declare o uhi_private.pack_orders%rowtype; c uhi_private.pack_settlement_config%rowtype;
 e uhi_private.pack_terminal_events%rowtype; g uhi_private.pack_grants%rowtype;
 l uhi_private.lots%rowtype; granted boolean; cutoff timestamptz; new_lot uuid;
begin
 if p_actor is null or p_order is null or p_payment is null or p_state is null
 or p_state not in ('finished','refunded') or p_digest is null
 or p_digest !~ '^[0-9a-f]{64}$' then return 'denied'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then return 'unavailable'; end if;
 select * into c from uhi_private.pack_settlement_config where singleton for update;
 if not found then return 'unavailable'; end if;
 select * into o from uhi_private.pack_orders where order_id=p_order for update;
 if not found or o.actor is distinct from p_actor or o.payment_id is distinct from p_payment
 or o.credits is distinct from p_credits or o.price_cents is distinct from p_price
 or o.policy_revision is distinct from p_revision or o.pay_currency is distinct from p_currency
 or o.quote_units is distinct from p_quote then return 'denied'; end if;
 if not exists(select 1 from uhi_private.merchant_payment_bindings b
 where b.provider=o.provider and b.payment_id=o.payment_id and b.product='UHI_PACK'
 and b.order_id=o.order_id and b.actor=o.actor) then return 'denied'; end if;
 if p_state='finished' and (p_paid is null or p_paid<o.quote_units
 or p_paid>=1e50::numeric or p_paid<>trunc(p_paid)) then return 'denied'; end if;
 if p_state='refunded' and p_paid is not null then return 'denied'; end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text));
 perform 1 from uhi_private.wallets where actor=p_actor for update;
 cutoff:=clock_timestamp();
 select * into g from uhi_private.pack_grants where order_id=p_order;
 granted:=found;
 if granted then
  select * into l from uhi_private.lots where actor=g.actor and lot_id=g.lot_id for update;
  if not found or g.actor<>p_actor or l.kind<>'purchased'
   or l.source_key<>'pack:'||p_order or l.issued<>o.credits then
   raise exception 'PACK_LOT_INTEGRITY';
  end if;
 elsif exists(select 1 from uhi_private.lots where actor=p_actor and source_key='pack:'||p_order)
 then raise exception 'PACK_UNTRACKED_LOT'; end if;
 if exists(select 1 from uhi_private.pack_terminal_events
 where order_id=p_order and state='finished') is distinct from granted
 then raise exception 'PACK_EVENT_INTEGRITY'; end if;
 if granted and ((l.revoked_at is not null) is distinct from
 (exists(select 1 from uhi_private.pack_terminal_events where order_id=p_order and state='refunded')))
 then raise exception 'PACK_REFUND_INTEGRITY'; end if;

 -- Refund is irreversible, including when no lot ever existed.
 if p_state='finished' and exists(select 1 from uhi_private.pack_terminal_events
 where order_id=p_order and state='refunded') then return 'denied'; end if;
 select * into e from uhi_private.pack_terminal_events where order_id=p_order and state=p_state;
 if found then
  if e.evidence_sha256<>p_digest or e.paid_units is distinct from p_paid
  then return 'reconcile'; end if;
  return 'replay';
 end if;
 if p_state='refunded' then
  insert into uhi_private.pack_terminal_events(order_id,state,evidence_sha256,paid_units)
  values(p_order,'refunded',p_digest,null);
  if granted then
   update uhi_private.lots set revoked_at=cutoff where actor=p_actor and lot_id=g.lot_id;
  end if;
  -- Preserve available/held/charged and original grant ledger; revoked lots
  -- are not spendable. No refund money transfer or cost cancellation here.
  return 'refund_recorded';
 end if;
 if not c.enabled or c.expiry_days is null then return 'disabled'; end if;
 if not exists(select 1 from auth.users u where u.id=p_actor
 and u.is_anonymous is false and u.email_confirmed_at<=cutoff) then return 'denied'; end if;
 insert into uhi_private.pack_terminal_events(order_id,state,evidence_sha256,paid_units)
 values(p_order,'finished',p_digest,p_paid);
 new_lot:=public.uhi_grant_credits(p_actor,'pack:'||p_order,'purchased',o.credits,
 cutoff+make_interval(days=>c.expiry_days));
 insert into uhi_private.pack_grants(order_id,actor,lot_id) values(p_order,p_actor,new_lot);
 return 'granted_new';
end $settle$;
revoke all on function uhi_private.apply_pack_terminal_evidence(uuid,text,text,text,text,integer,integer,text,text,numeric,numeric)
 from public,anon,authenticated,service_role;
-- Existing credit_lot_eligible remains unchanged; purchased credits unavailable.
commit;
