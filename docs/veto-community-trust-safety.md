# VETO Community Trust & Safety V1

## Deployment boundaries

- **Code:** `feat/veto-community-trust-safety-20261112`, stacked on the Community PR #773 branch. Not merged or deployed to the main Charts Render service.
- **Database:** Consumer Charts-only Supabase `zomtqhwbkzvgbaxfzxvs` in LABS2. The additive migration `veto_charts_community_trust_safety_v1` has been **APPLIED** successfully. Source in `supabase/charts-migrations/20261112110000_veto_community_trust_safety.sql`. Do not reapply or copy into institutional migrations.
- **Institutional VETO Intelligence and Paper trading** remain isolated. No secrets, private service role or live trading.

## Scope

1. Members can flag published comments with a reason (15–1000 characters). Existing idea reports remain intact.
2. A bilingual RU/EN moderation console is available at `/community/moderation` in both Charts application and isolated static review router.
3. The queue merges idea and comment reports, includes an excerpt, and supports open/reviewed/dismissed filters.
4. A moderator can hide or restore an idea/comment and mark a report reviewed or dismissed. Each state transition records a reason, moderator identity and timestamp in a **private append-only audit table**.
5. The public schema contains only narrowly granted RPCs; both run as definer but explicitly check `auth.uid()` against a private moderator roster on every invocation, before reading reports or modifying content.

## Security

- RLS enabled on `public.vc_community_comment_reports`.
- Anonymous users cannot read comments reports or execute moderation RPCs.
- Registered users may read only their own comment reports and insert reports for published comments. No direct UPDATE or DELETE.
- Private moderator roster and audit log are not exposed to browser roles; no `user_metadata` authorization.
- The moderator RPCs are deliberately granted to `authenticated` only so the private roster check can distinguish authorized members. Security advisors may flag public SECURITY DEFINER functions as WARN; their private-roster guard and permission restrictions are intentional and must still be audited.
- The original idea snapshot is never modified by moderation. Hidden ideas/comments become invisible via existing status-filtered RLS.
- No moderator has been silently appointed. A privileged Charts database operator must verify the intended Auth user ID and explicitly add it to `vc_community_internal.moderators`, with user approval, before anyone can access the console.

## Operational workflows

- **Intake:** Review `open` reports. Confirm complaint against the visible text, context, and reason.
- **Hide:** Enter rationale; the content status becomes `hidden`, and the report can be marked reviewed. Hidden posts are not erased.
- **Dismiss:** Enter rationale and mark the report dismissed while leaving content visible.
- **Restore:** If prior removal was erroneous, restore status to `published` with a new audited reason.
- **Escalate:** Serious abuse, doxxing, impersonation, guaranteed-return claims and suspicious promotions require manual follow-up and account-level abuse handling. That account-level control is **not yet implemented**.
- **Data retention:** The audit is append-only; account deletion/retention obligations require a dedicated policy before broad public launch.

## Pre-release checks still required

- `node --test tests/veto-community-trust-safety.test.mjs`
- `node scripts/generate-route-tree.mjs && npm run typecheck && npm run typecheck:charts`
- Render static review build for this stacked branch or a full supported CI runner.
- Browser QA with RU/EN switching on desktop and mobile; unauthorized users must see no reports.
- Two-account Auth/RLS test, then a separately authorized moderator test of hide / restore / review / dismiss.
- Confirm operational moderation staffing and privacy policy before general availability.

Do **not** set production Charts branch to this stacked branch before the central release manager completes integration checks.
