-- PROPOSED ONLY after 009I29. Never enable in production without approved
-- economics, real PostgreSQL/concurrency acceptance, runtime admission and
-- independent merchant/funding evidence. Paid-only candidate; FREE excluded
-- pending explicit commercial policy. No new credits or budget funding.
begin;
create table uhi_private.pack_spend_config (
 singleton boolean primary key default true check(singleton),
 plus_enabled boolean not null default false,
 pro_enabled boolean not null default false
);
insert into uhi_private.pack_spend_config(singleton) values(true);
alter table uhi_private.pack_spend_config enable row level security;
revoke all on uhi_private.pack_spend_config from public,anon,authenticated,service_role;

-- Owner-only switches, synchronized with reserve/claim/refund using the
-- existing company lock. Do not grant execution to runtime/service role.
create function uhi_private.set_pack_spend_policy(p_plus boolean,p_pro boolean)
returns void language plpgsql security definer set search_path='' as $policy$
begin
 if p_plus is null or p_pro is null then raise exception 'INVALID_PACK_SPEND_POLICY'; end if;
 perform 1 from uhi_private.company_budget where singleton for update;
 if not found then raise exception 'BUDGET_UNAVAILABLE'; end if;
 update uhi_private.pack_spend_config set plus_enabled=p_plus,pro_enabled=p_pro where singleton;
 if not found then raise exception 'PACK_POLICY_UNAVAILABLE'; end if;
end $policy$;
revoke all on function uhi_private.set_pack_spend_policy(boolean,boolean)
from public,anon,authenticated,service_role;

-- This predicate is NOT entitlement or execution authority. The existing
-- authorized reserve/claim paths must hold verified billing proof and the
-- company lock; balance projection passes only a verified current paid term.
-- Existing mode/depth/endpoint, consent, cost hold and budget gates remain.
create function uhi_private.pack_lot_spend_candidate(p_actor uuid,p_lot uuid,
 p_order text,p_revision text,p_cutoff timestamptz) returns boolean
language sql stable set search_path='' as $pack_eligibility$
 select coalesce((
  select l.revoked_at is null and l.kind='purchased'
   and l.expires_at is not null and l.expires_at>p_cutoff
   and l.source_key='pack:'||o.order_id and l.issued=o.credits
   and e.recorded_at<=p_cutoff and e.paid_units>=o.quote_units
   and p_order is not null and p_revision is not null
   and (t.term->>'order_id')=p_order and (t.term->>'policy_revision')=p_revision
   and (t.term->>'starts_at')::timestamptz<=p_cutoff
   and (t.term->>'ends_at')::timestamptz>p_cutoff
   and case t.term->>'plan' when 'PLUS' then c.plus_enabled when 'PRO' then c.pro_enabled else false end
   and exists(select 1 from uhi_private.ledger j where j.actor=l.actor and j.lot_id=l.lot_id
    and j.kind='grant' and j.amount=l.issued and j.request_id is null)
   and not exists(select 1 from uhi_private.pack_terminal_events f where f.order_id=o.order_id and f.state='refunded')
  from uhi_private.lots l
  join uhi_private.pack_grants g on g.actor=l.actor and g.lot_id=l.lot_id
  join uhi_private.pack_orders o on o.order_id=g.order_id and o.actor=g.actor
  join uhi_private.pack_terminal_events e on e.order_id=o.order_id and e.state='finished'
  join uhi_private.merchant_payment_bindings b on b.provider=o.provider and b.payment_id=o.payment_id
   and b.product='UHI_PACK' and b.order_id=o.order_id and b.actor=o.actor
  cross join uhi_private.pack_spend_config c
  cross join lateral (select uhi_private.current_paid_term(p_actor) as term) t
  where l.actor=p_actor and l.lot_id=p_lot and c.singleton
 ),false)
$pack_eligibility$;
revoke all on function uhi_private.pack_lot_spend_candidate(uuid,uuid,text,text,timestamptz)
from public,anon,authenticated,service_role;

-- Preserve every 009I13 subsidy, promotional and monthly branch verbatim.
-- Only add the purchased branch. Existing reserve, claim and balance reuse it.
create or replace function uhi_private.credit_lot_eligible(p_actor uuid,p_lot uuid,
 p_order text,p_revision text,p_cutoff timestamptz) returns boolean
language sql stable set search_path='' as $eligibility$
 select coalesce((select l.revoked_at is null
  and (l.expires_at is null or l.expires_at>p_cutoff)
  and case
   when l.kind='welcome' or (l.kind='promotional' and l.source_key like 'free-monthly:%') then
    exists(select 1 from uhi_private.subsidy_config where singleton and enabled)
    and exists(select 1 from uhi_private.subsidy_grants g
      join uhi_private.free_activations a on a.actor=g.actor and a.activation_id=g.activation_id
      where g.actor=l.actor and g.lot_id=l.lot_id and g.source_key=l.source_key
      and g.credits=l.issued and g.expires_at=l.expires_at
      and a.revoked_at is null and a.approved_at<=p_cutoff and a.active_until>p_cutoff
      and p_order is null and p_revision is null
      and not uhi_private.subsidy_paid_active(l.actor,p_cutoff)
      and exists(select 1 from auth.users u where u.id=l.actor and u.is_anonymous is false
        and u.email_confirmed_at is not null and u.email_confirmed_at<=p_cutoff
        and ((g.kind='welcome' and l.kind='welcome'
          and p_cutoff<u.email_confirmed_at+interval '168 hours'
          and g.expires_at=u.email_confirmed_at+interval '168 hours')
         or (g.kind='free_monthly' and l.kind='promotional'
          and p_cutoff>=u.email_confirmed_at+interval '168 hours'))))
   when l.kind='promotional' then p_order is not null or uhi_private.free_activation_valid(l.actor,p_cutoff)
   when l.kind='monthly' then p_order is not null and p_revision is not null
    and exists(select 1 from uhi_private.ai_paid_terms t
      where t.actor=l.actor and t.lot_id=l.lot_id and t.order_id=p_order
      and t.policy_revision=p_revision and t.revoked_at is null
      and t.starts_at<=p_cutoff and t.ends_at>p_cutoff
      and l.source_key='paid:'||t.order_id and l.issued=t.credits
      and l.expires_at=t.ends_at
      and not exists(select 1 from uhi_private.paid_refund_tombstones f where f.order_id=t.order_id))
   when l.kind='purchased' then uhi_private.pack_lot_spend_candidate(l.actor,l.lot_id,p_order,p_revision,p_cutoff)
   else false end
 from uhi_private.lots l where l.actor=p_actor and l.lot_id=p_lot),false)
$eligibility$;
revoke all on function uhi_private.credit_lot_eligible(uuid,uuid,text,text,timestamptz)
from public,anon,authenticated,service_role;
commit;
