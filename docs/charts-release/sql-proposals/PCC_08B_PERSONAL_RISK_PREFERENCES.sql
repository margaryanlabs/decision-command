-- PROPOSAL ONLY — apply to Charts LABS2 zomtqhwbkzvgbaxfzxvs after acceptance.
-- Personal modeling preferences only; no account balances, orders, credentials,
-- HELIX drafts, execution policy or entitlements.
begin;
create table public.vc_personal_risk_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision uuid not null,
 limits jsonb not null,
 constraint vc_personal_risk_limits_shape check (
  jsonb_typeof(limits)='object'
  and limits ?& array['positionLimitPct','dailyLimitPct','drawdownLimitPct','concentrationLimitPct','grossLimitMultiple']
  and limits - array['positionLimitPct','dailyLimitPct','drawdownLimitPct','concentrationLimitPct','grossLimitMultiple'] = '{}'::jsonb
  and case when jsonb_typeof(limits->'positionLimitPct')='number'
    and jsonb_typeof(limits->'dailyLimitPct')='number'
    and jsonb_typeof(limits->'drawdownLimitPct')='number'
    and jsonb_typeof(limits->'concentrationLimitPct')='number'
    and jsonb_typeof(limits->'grossLimitMultiple')='number'
   then (limits->>'positionLimitPct')::numeric between 0.01 and 100
    and (limits->>'dailyLimitPct')::numeric between 0.01 and 100
    and (limits->>'drawdownLimitPct')::numeric between 0.01 and 100
    and (limits->>'concentrationLimitPct')::numeric between 0.01 and 1000
    and (limits->>'grossLimitMultiple')::numeric between 0.01 and 125
   else false end
 )
);
alter table public.vc_personal_risk_preferences enable row level security;
revoke all on public.vc_personal_risk_preferences from public, anon, authenticated;
grant select, insert, delete on public.vc_personal_risk_preferences to authenticated;
grant update (limits,revision) on public.vc_personal_risk_preferences to authenticated;
create policy "pcc risk preferences owner read" on public.vc_personal_risk_preferences for select to authenticated using ((select auth.uid())=user_id);
create policy "pcc risk preferences owner insert" on public.vc_personal_risk_preferences for insert to authenticated with check ((select auth.uid())=user_id);
create policy "pcc risk preferences owner update" on public.vc_personal_risk_preferences for update to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "pcc risk preferences owner delete" on public.vc_personal_risk_preferences for delete to authenticated using ((select auth.uid())=user_id);
comment on table public.vc_personal_risk_preferences is 'User-owned illustrative risk preferences; never an execution limit or authority.';
commit;
