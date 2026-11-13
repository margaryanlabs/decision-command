# VETO Charts V151 — read-only production DB RLS / owner-RPC audit
**Date:** 2026-11-13  |  **Project:** dedicated consumer Charts Supabase `zomtqhwbkzvgbaxfzxvs`
**Mode:** production schema metadata READ ONLY. No user rows or tokens retrieved, no SQL DDL, no account creation, no migration or policy change.

## Verified directly against actual database metadata

Queries of `pg_class`, `pg_policies`, `pg_proc` and `information_schema.columns` returned:
- **31 public base tables with RLS enabled**, including all consumer Profiles, Community, billing, Paper and prospective evidence tables queried. This alone is not full owner isolation proof.
- **39 public consumer RLS policies**, with owner-scoped `auth.uid() = user_id` policies on `vc_profiles`, `vc_watchlist`, `vc_billing_orders`, `vc_billing_memberships`, `vc_billing_notifications`, `vc_entitlements`, owner actions and Community private relation tables.
- `vc_billing_orders`, `vc_billing_memberships`, and `vc_billing_notifications` grant authenticated **SELECT only**, not direct INSERT or UPDATE. `vc_billing_events` and `vc_billing_founding_seats` have no direct authenticated SELECT. Merchant state changes depend on service-authorized atomic payment RPC.
- `veto_chart_paper_agents`, `veto_chart_paper_fills`, `veto_chart_paper_ticks`, `veto_chart_paper_audit_chain`: **no direct SELECT privilege** for anon OR authenticated, even for the owning user. Owner access is through bounded privileged RPCs.
- `veto_chart_paper_public_hashes` and `veto_chart_paper_public_audit_heads` intentionally grant public SELECT. Do not treat them as owner-private.
- `vc_community_ideas` / `vc_community_comments` / `vc_community_idea_originals` / `vc_community_idea_snapshots` use public-published-or-author visibility. `vc_community_profiles` is a public profile projection (user ID, display name, bio, locale and timestamps), with no email field in its schema. Community reports/bookmarks/follows are owner-visible through RLS.
- `vc_community_moderate` and `vc_community_moderation_queue` are SECURITY DEFINER and callable by `authenticated` only; their definitions check `auth.uid()` against `vc_community_internal.moderators` before exposing reports or changing statuses, require bounded inputs, and use a locked `search_path`.
- 21 examined consumer RPC/trigger functions. **Only three SECURITY DEFINER Paper functions are executable by anon**:
  `veto_chart_paper_observer`, `veto_chart_paper_public_runs`, `veto_chart_paper_decision_chain_v140`. Their actual SQL restricts direct public selection to `public_observer = true`. Decision-chain additionally checks owner UID before accessing nonpublic runs.
- The private helper `veto_chart_paper_view_run` is not directly callable by anon/authenticated. Its own definition limits rows to public observers or matching owner UID. The owner dashboard selects only `owner_user_id = auth.uid()` before calling the helper.
- Existing `veto_chart_paper_control` checks `auth.uid()` and owner UID on PAUSE/RESUME. No service worker RPC is directly executable by anon/authenticated. No direct trading or payment privilege was added by this audit.

**Limit:** SECURITY DEFINER can bypass RLS and warrants ongoing review. Static inspection of SQL and grants plus anonymous no-row tests is not equivalent to real two-user session tests, transaction/economic safety, or a full pen-test.

## Actual issue found and fixed in repository

The first A/B QA harness wrongly treated `veto_chart_paper_agents` as directly SELECT-able by an authenticated owner. That table is **service-private**, so even a legitimate owner would receive 403/permission denial, creating a false failure. Corrected `scripts/veto-charts-v151-two-owner-rls-acceptance.mjs`:
1. Obtain two **genuine**, distinct, confirmed auth identities from their existing protected bearer tokens — never fake JWT claims.
2. Verify each private profile is readable only by its matching user.
3. Check cross-owner direct RLS on permitted owner-select fields for Community bookmarks, reports, follows, reactions, watchlist, billing history.
4. For Paper, query **owner-authorized `veto_chart_paper_dashboard` RPC**, ensure private runs do not appear in the other owner's dashboard, then try the other owner's real bearer against the private decision-chain, audit and surveillance RPC; require denial.
5. Require actual private Paper and Community fixtures for CORE certification; empty accounts are **INCONCLUSIVE**, never PASS.
6. Paid membership/order/notification fixture proof is separate and only can be certified after explicit merchant acceptance; opt-in `VETO_CHARTS_AB_REQUIRE_BILLING_FIXTURES=true` makes payment A/B fixtures mandatory for commercial QA.

`tests/veto-charts-v151-two-owner-acceptance-contract.test.mjs` is included in V151 CI to prevent regression to invalid direct Paper reads or fake user fixtures. The real operator-only A/B suite is **not** in public CI because it requires two genuine sessions. Do not send these bearer tokens through ChatGPT messages, store them in GitHub, or configure them as `VITE_*` variables in any static or public QA service.

## Outstanding genuine release blockers

- Provide two verified owner A/B sessions via protected test runner; create permitted private Paper and Community fixture records via normal account interfaces only, then run dedicated A/B acceptance.
- Distinguish public/author visibility of Community ideas from actually private signed storage attachments; browser and multi-user access check required.
- Confirm Supabase Auth OTP **delivery**, redirect allowlist and account session continuity on actual domain and Android/Fold browser. Read-only provider settings are insufficient.
- Execute real NOWPayments signed IPN/reconciliation/under/overpaid/refund and entitlement expiry tests on a protected server with isolated merchant credentials before setting `VETO_CHARTS_PAYMENTS_ENABLED=true`; no dry-run pretending to be provider success.
- Verify real chart/Paper timestamps and chart→Community screenshot behavior in browser. No fabricated fills or future candles.
- All release gates must run against the exact immutable integrated SHA, with production rollback and monitoring.

**Release status:** isolated QA allowed; public signups, live payments, production promotion **NOT yet approved**.
