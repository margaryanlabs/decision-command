-- PROPOSED ONLY after 009I12 on a fresh isolated database.
-- Fixed provisional catalogue: FREE 50/calendar month UTC, Welcome 100/7 days once.
-- No actual free enrollment, payment, pack issuance, provider or scheduler.
-- Owner-managed activation and cumulative subsidy cap; default off.
-- Existing candidate policy: seven days from verified email confirmation;
-- FREE after trial, no stacking with a current paid membership.
begin;
create table uhi_private.free_activations (
 actor uuid primary key references auth.users(id),
 activation_id uuid not null unique default gen_random_uuid(),
 approved_at timestamptz not null default clock_timestamp(),
 active_until timestamptz not null,
 revoked_at timestamptz,
 unique(actor,activation_id),
 check(isfinite(approved_at) and isfinite(active_until) and active_until>approved_at)
);
create table uhi_private.subsidy_config (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 cumulative_cap bigint not null default 0 check(cumulative_cap between 0 and 1000000000000)
);
insert into uhi_private.subsidy_config(singleton) values(true);
create table uhi_private.subsidy_grants (
 actor uuid not null,
 activation_id uuid not null,
 source_key text not null,
 kind text not null check(kind in ('welcome','free_monthly')),
 credits bigint not null,
 cost_ceiling bigint not null,
 expires_at timestamptz not null,
 lot_id uuid not null,
 primary key(actor,source_key),
 unique(actor,lot_id),
 foreign key(actor,activation_id) references uhi_private.free_activations(actor,activation_id),
 foreign key(actor,lot_id) references uhi_private.lots(actor,lot_id),
 check((kind='welcome' and credits=100 and source_key='welcome:v1')
 or (kind='free_monthly' and credits=50 and source_key ~ '^free-monthly:[0-9]{4}-[0-9]{2}$')),
 check(cost_ceiling=credits*1000)
);
alter table uhi_private.free_activations enable row level security;
alter table uhi_private.subsidy_config enable row level security;
alter table uhi_private.subsidy_grants enable row level security;
revoke all on uhi_private.free_activations,uhi_private.subsidy_config,uhi_private.subsidy_grants
 from public,anon,authenticated,service_role;

-- Conservative exclusion of a current paid term or Charts paid membership.
-- Does not establish any AI entitlement. No row locks in this predicate.
create function uhi_private.subsidy_paid_active(p_actor uuid,p_cutoff timestamptz)
 returns boolean language sql stable set search_path='' as $paid_active$
 select exists(select 1 from uhi_private.ai_paid_terms t where t.actor=p_actor
  and t.lot_id is not null and t.revoked_at is null and t.starts_at<=p_cutoff and t.ends_at>p_cutoff)
 or exists(select 1 from public.vc_billing_memberships m where m.user_id=p_actor
  and m.status in ('active','cancel_at_period_end') and m.active_from<=p_cutoff and m.active_until>p_cutoff)
$paid_active$;
-- Only trusted authenticated server may call this after separate abuse review.
-- Caller cannot select credit quantity, source key, cost or expiry. Owner must
-- approve activation independently; verified email alone never grants access.
create function uhi_private.grant_customer_subsidy(p_actor uuid,p_kind text)
 returns text language plpgsql security definer set search_path='' as $subsidy$
declare b uhi_private.company_budget%rowtype; c uhi_private.subsidy_config%rowtype;
 a uhi_private.free_activations%rowtype; g uhi_private.subsidy_grants%rowtype;
 cutoff timestamptz; confirmed_at timestamptz; trial_end timestamptz; expiry timestamptz; source text; lot_kind text; n bigint; cost bigint; total bigint; lot uuid;
begin
 if p_actor is null or p_kind is null or p_kind not in ('welcome','free_monthly') then return 'denied'; end if;
 select * into b from uhi_private.company_budget where singleton for update;
 if not found or not b.enabled then return 'disabled'; end if;
 select * into c from uhi_private.subsidy_config where singleton for update;
 if not found or not c.enabled then return 'disabled'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text));
 cutoff:=clock_timestamp();
 select * into a from uhi_private.free_activations where actor=p_actor for update;
 if not found or a.revoked_at is not null or a.approved_at>cutoff or a.active_until<=cutoff then return 'denied'; end if;
 select u.email_confirmed_at into confirmed_at from auth.users u
 where u.id=p_actor and u.is_anonymous is false and u.email_confirmed_at<=cutoff;
 if not found or confirmed_at is null or uhi_private.subsidy_paid_active(p_actor,cutoff) then return 'denied'; end if;
 trial_end:=confirmed_at+interval '168 hours';
 if p_kind='welcome' then
  if cutoff>=trial_end then return 'denied'; end if;
  source:='welcome:v1'; lot_kind:='welcome'; n:=100; expiry:=trial_end;
 else
  if cutoff<trial_end then return 'denied'; end if;
  source:='free-monthly:'||to_char(cutoff at time zone 'UTC','YYYY-MM');
  lot_kind:='promotional'; n:=50;
  expiry:=(date_trunc('month',cutoff at time zone 'UTC')+interval '1 month') at time zone 'UTC';
 end if;
 cost:=n*1000;
 select * into g from uhi_private.subsidy_grants where actor=p_actor and source_key=source;
 if found then
  if g.activation_id<>a.activation_id or g.expires_at<=cutoff or g.expires_at is distinct from expiry then return 'denied'; end if;
  if not exists(select 1 from uhi_private.lots l where l.actor=p_actor and l.lot_id=g.lot_id
   and l.source_key=source and l.kind=lot_kind and l.issued=n and l.expires_at=g.expires_at
   and l.revoked_at is null) then raise exception 'SUBSIDY_LOT_INTEGRITY'; end if;
  return 'replay_granted';
 end if;
 -- Reject pre-existing untracked sources; no implicit migration of legacy grants.
 if exists(select 1 from uhi_private.lots l where l.actor=p_actor
  and (l.source_key=source or (p_kind='welcome' and l.kind='welcome'))) then return 'denied'; end if;
 select coalesce(sum(cost_ceiling),0) into total from uhi_private.subsidy_grants;
 -- Cumulative liability ceiling is NOT added again to actual spend. Global
 -- execution holds still enforce actual funding at dispatch. No auto top-up.
 if c.cumulative_cap>b.funded_cap-b.protected_reserve
 or cost>c.cumulative_cap-total or cost>greatest(0,b.funded_cap-b.protected_reserve-b.spent-b.held)
 or (p_kind='welcome' and cost>b.welcome_cap-b.welcome_committed) then return 'budget_unavailable'; end if;
 lot:=public.uhi_grant_credits(p_actor,source,lot_kind,n,expiry);
 insert into uhi_private.subsidy_grants(actor,activation_id,source_key,kind,credits,cost_ceiling,expires_at,lot_id)
 values(p_actor,a.activation_id,source,p_kind,n,cost,expiry,lot);
 if p_kind='welcome' then
  update uhi_private.company_budget set welcome_committed=welcome_committed+cost where singleton;
 end if;
 return 'granted_new';
end $subsidy$;

-- FREE generic promotional lots also require current approved access.
-- Called under the actor advisory lock by the scoped reserve/claim functions.
create function uhi_private.free_activation_valid(p_actor uuid,p_cutoff timestamptz)
 returns boolean language sql stable set search_path='' as $free_activation$
 select not uhi_private.subsidy_paid_active(p_actor,p_cutoff)
 and exists(select 1 from uhi_private.free_activations a
  join auth.users u on u.id=a.actor
  where a.actor=p_actor and a.revoked_at is null and a.approved_at<=p_cutoff
  and a.active_until>p_cutoff and u.is_anonymous is false
  and u.email_confirmed_at is not null and u.email_confirmed_at<=p_cutoff)
$free_activation$;
revoke all on function uhi_private.free_activation_valid(uuid,timestamptz)
 from public,anon,authenticated,service_role;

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
   else false end
 from uhi_private.lots l where l.actor=p_actor and l.lot_id=p_lot),false)
$eligibility$;

-- Disable legacy caller-selected welcome amounts. Existing owner-only grant
-- remains the internal accounting primitive, not a consumer endpoint.
revoke all on function uhi_private.grant_welcome(uuid,bigint,bigint,timestamptz),
 uhi_private.grant_customer_subsidy(uuid,text),
 uhi_private.credit_lot_eligible(uuid,uuid,text,text,timestamptz),
 uhi_private.subsidy_paid_active(uuid,timestamptz)
 from public,anon,authenticated,service_role;
grant execute on function uhi_private.grant_customer_subsidy(uuid,text) to service_role;
-- Narrow runtime projection: no browser RPC, no grant, no external call.
-- A paid projection requires fresh persisted billing proof in the same
-- transaction. If paid proof fails, never silently downgrade to FREE.
-- Empty limited-mode approvals are intentional until a separate approved
-- per-mode policy is persisted. Use ceil(start)/floor(end) conservatively.
create function uhi_private.read_current_ai_activation(p_actor uuid) returns jsonb
language plpgsql security definer set search_path='' as $runtime_activation$
declare t jsonb; a uhi_private.free_activations%rowtype;
 cutoff timestamptz; starts_at timestamptz; ends_at timestamptz;
 plan text; source text; order_id text; revision text;
begin
 if p_actor is null then return null; end if;
 perform 1 from uhi_private.company_budget where singleton and enabled for update;
 if not found then return null; end if;
 t:=uhi_private.current_paid_term(p_actor);
 if t is not null then
  plan:=t->>'plan'; order_id:=t->>'order_id'; revision:=t->>'policy_revision';
  starts_at:=(t->>'starts_at')::timestamptz; ends_at:=(t->>'ends_at')::timestamptz;
  if not uhi_private.lock_current_billing_proof(p_actor,order_id,plan,starts_at,ends_at)
  then return null; end if;
  source:='approved_ai_monthly';
 else
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_actor::text));
  cutoff:=clock_timestamp();
  if uhi_private.subsidy_paid_active(p_actor,cutoff) then return null; end if;
  select * into a from uhi_private.free_activations where actor=p_actor for update;
  if not found or a.revoked_at is not null then return null; end if;
  plan:='FREE'; source:='approved_ai_free'; starts_at:=a.approved_at; ends_at:=a.active_until;
 end if;
 cutoff:=clock_timestamp();
 if not (starts_at<=cutoff and cutoff<ends_at)
 or not exists(select 1 from auth.users u where u.id=p_actor and u.is_anonymous is false
  and u.email_confirmed_at is not null and u.email_confirmed_at<=cutoff)
 then return null; end if;
 return jsonb_build_object('actor',p_actor,'plan',plan,'source',source,'order_id',order_id,
 'starts_ms',ceil(extract(epoch from starts_at)*1000)::bigint,
 'ends_ms',floor(extract(epoch from ends_at)*1000)::bigint,'policy_revision',revision);
end $runtime_activation$;
revoke all on function uhi_private.read_current_ai_activation(uuid) from public,anon,authenticated,service_role;
grant execute on function uhi_private.read_current_ai_activation(uuid) to service_role;
commit;
