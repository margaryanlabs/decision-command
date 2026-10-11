-- PRODUCT UNIFICATION: read-only entitlement ownership, October 2026.
-- The service-role lookup can be unavailable without production server secrets.
-- This policy lets a verified user's JWT read ONLY its own subscription rows.
-- No write grants and no admin, payment, trading, or execution privileges.
begin;
alter table public.veto_entitlements enable row level security;
grant select on public.veto_entitlements to authenticated;
drop policy if exists veto_entitlements_self_read on public.veto_entitlements;
create policy veto_entitlements_self_read on public.veto_entitlements
for select to authenticated
using (user_id = (select auth.uid()));
commit;
