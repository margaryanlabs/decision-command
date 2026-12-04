# V202 — LABS2 Charts Supabase security triage (read-only; 2026-11-15)

**Project:** `zomtqhwbkzvgbaxfzxvs` (Charts ONLY). Never confuse with
institutional VETO Intelligence Supabase or the isolated HELIX QA project.

## What was actually checked
- Connected Supabase Security Advisors read-only, observed 2026-11-15.
- Read-only `pg_catalog.pg_proc`, `has_function_privilege`,
  `pg_get_functiondef` for high-impact user/public functions.
- **No role GRANT/REVOKE, no SQL DDL, no Auth settings, no RLS policy applied.**

### Advisor categories
1. 3 `anon`-callable SECURITY DEFINER functions (risk needs review).
2. 10 `authenticated`-callable SECURITY DEFINER functions, with shared
   signatures from group 1 (risk needs review).
3. 22 tables with RLS enabled and no policies; many are deliberately
   **server-only**, including `vc_live_*`, `vc_billing_*`, internal Paper,
   and Telegram tables. RLS/no-policy alone is not proof of public exposure.
4. Leaked-password protection disabled in Supabase Auth (administrative
   configuration issue, not a frontend CSS bug).

## Public Paper functions — do not blindly revoke production roles
- `public.veto_chart_paper_observer()` and
  `public.veto_chart_paper_public_runs()` are intentionally public Paper
  observer feeds. SQL selects only `public_observer=true` agents and
  delegates to `veto_chart_paper_view_run(uuid)`.
- The helper `veto_chart_paper_view_run(uuid)` has no direct anon/auth
  EXECUTE according to `has_function_privilege`, and its SELECT restricts
  rows to `public_observer` or `owner_user_id=auth.uid()`.
- `public.veto_chart_paper_decision_chain_v140(uuid,int)` is callable by
  anon for the public observer feed; its owner filter explicitly requires
  `public_observer=true` OR a matching non-null `auth.uid()` for
  nonpublic runs, and limits pages to 40.
- `veto_chart_paper_control(...)` checks `auth.uid()`, applies owner
  predicates and limits active Paper agents. `vc_community_moderate(...)`
  explicitly checks a private moderators membership before privileged writes.

**Conclusion:** These findings are NOT proven data leaks by the advisor
alone. Broadly revoking EXECUTE on all definer functions would also break
the public observer UI and authenticated Paper controls. No blind SQL
mutation is authorized by a source-only audit. Independently test the
runtime grants and RLS with anonymous/user A/user B sessions.

## Concrete acceptance for security sign-off
- Anonymous query for any private Paper run returns no details, including
  through definer wrappers; public observer still works.
- User A cannot read/control A's private run when impersonating user B,
  including `decision_chain_v140`, evidence and audit-status RPCs.
- User A cannot moderate without an approved `vc_community_internal.moderators`
  row; verify actor is derived from `auth.uid()`, not user_metadata.
- No `anon`/`authenticated` direct table SELECT or EXECUTE on new
  `vc_live_*` vault/ledger functions. Check `PUBLIC`-inherited grants too.
- Review each of the 10 authenticated definer functions; do not assume
  explicit `auth.uid()` guard implies complete authorisation.
- Set up leaked-password protection in Auth dashboard as a separate
  owner-approved change. Check existing OTP login does not rely on passwords.
- Test signed client HTTP and service-role secret isolation (never use
  the institutional Supabase project or VITE-prefixed secret variables).
- After applying any reviewed migration, rerun Security Advisors and
  verify unchanged public functionality.

## Source documentation
- Supabase Database Functions:
  https://supabase.com/docs/guides/database/functions
- Security Advisor lint 0028:
  https://supabase.com/docs/guides/observability/advisors?lint=0028_anon_security_definer_function_executable
- Security Advisor lint 0029:
  https://supabase.com/docs/guides/observability/advisors?lint=0029_authenticated_security_definer_function_executable

## Risk status
**OPEN:** no adversarial two-owner/anon executable acceptance, no QA
schema apply, and no verified Auth configuration hardening yet.
**PASS:** read-only inventory, explicit intended-public vs private
boundaries identified, zero production mutations.
