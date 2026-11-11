# VETO Charts / V123 production preflight and account-isolation checklist

**Review:** 2026-11-11 (GitHub / Supabase project snapshots from 2026-11-10 UTC)
**Status:** FAIL / HOLD — review branch only; do NOT promote V118–V123

## Evidence obtained via read-only connected Supabase inspection

| Area | Observation | Consequence |
| --- | --- | --- |
| Charts Supabase (LABS2, `zomtqhwbkzvgbaxfzxvs`) | `ACTIVE_HEALTHY` | Project exists; does NOT guarantee schema or environment variables |
| Charts Market Memory | `to_regclass('public.veto_chart_prospective_receipts') IS NULL` | Prospective receipt GET, Capture and passport cannot work against this DB |
| Charts Market Memory outcomes | `to_regclass('public.veto_chart_prospective_outcomes') IS NULL` | Later outcome checks cannot be persisted |
| Charts Paper Bot | 3 paper agents, 9,759 paper ticks, 324 modeled fills | Actual data is stored; no proven P&L or external exchange execution |
| Intelligence Supabase (`iabqsmenoiksrnyoxabz`) | Project status `PAUSING`; table inspection failed | Do not depend on institutional live feed until service is confirmed healthy |
| GitHub Actions / PR #759 | Runs end `startup_failure` before tests | Source-level checks are NOT verified CI |
| Vercel QA | `Deployment rate limited — retry in 24 hours` | Cannot certify browser QA or a new production release |

Values in this table are observations at the stated review, not lifetime guarantees.

### Security advisor review (Charts)
- `rls_enabled_no_policy` for 11 tables, including paper and Telegram
  private tables. RLS enabled without an exposed policy can be **intended
  deny-all** when tables are only accessed by controlled SECURITY DEFINER
  routines. Do NOT create `USING (true)` policies to suppress this warning.
- Advisor warned about 2 anonymous `SECURITY DEFINER` RPCs
  (`veto_chart_paper_observer`, `veto_chart_paper_public_runs`) and 7
  authenticated `SECURITY DEFINER` callable endpoints. SQL inspection of
  `control`, `evidence` and `audit_status` found explicit `auth.uid()`
  checks and owner-vs-public-run predicates. Review remaining called
  functions, grants, and all response fields before declaring safe.
  Public observer RPCs intentionally publish public observer runs; verify no
  private rows can escape through `veto_chart_paper_view_run`.
- Supabase Auth `leaked password protection` currently disabled. Evaluate
  enabling it in Auth security settings and retest login/OTP UX.
- Supabase security advisor sources:
  https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
  https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
  https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## Implemented V123 in this review branch
- `src/domain/veto-charts-v123-memory-readiness.ts`: only PostgREST's
  PGRST205 / SQL 42P01 + exact approved prospective table path allow a
  `MEMORY_SCHEMA_NOT_APPLIED` classification. All other failures remain
  generic. Public clients receive `MEMORY_NOT_READY` or
  `MEMORY_UNAVAILABLE`, never raw DB errors or internal URL/credentials.
- `src/lib/chart-prospective-memory.server.ts` integrates this error
  classification without changing the owner permissions or rollout flag.
- `/api/charts-memory` and `/api/charts-decision-evidence` return a safe
  unactionable 503 when schema/config is missing, rather than fake history.
- Charts Market Memory and V122 Passport display an explicit unprovisioned
  state when the backend confirms that state.
- V122 Passport registers auth-revocation listener before awaiting the first
  session, closing a narrow sign-out-during-load race.
- `tests/veto-charts-v123-memory-readiness.test.mjs` covers safe
  classification and route/client wiring. The pure TS classifier was also
  executed separately with 19 local Node assertions. This does NOT count as
  the full CI suite or a production database integration test.
- `scripts/veto-charts-v123-owner-isolation-qa.mjs` is a READ-ONLY,
  secret-redacting **two-real-account** acceptance probe, disabled until
  supplied with a staging origin, two unrelated QA session tokens and one
  owner receipt ID via environment variables. It asserts 200 for account A
  vs. 404 for account B, 401 for no/forged bearer, 400 for extra/malformed
  parameters, and no private owner IDs or trade authority in the response.

## Required release order (no skipping)

1. Resolve GitHub Actions start failures and Vercel build quota limits.
2. Confirm Charts deployment uses its OWN Supabase project URL and valid
   server-side service-role key, checked against the authenticated public
   project origin. Do not copy keys between Charts/Intelligence projects.
3. Review `db/migrations/20261105_v210_chart_prospective_memory.sql`
   on a staging Supabase branch. Its base tables should remain
   service-role-only; `anon` / `authenticated` retain no direct grants.
   Get a migration diff, security advisor results, explicit human approval,
   and rollback strategy BEFORE touching the production Charts DB.
4. Verify both tables exist, owner-scoped POST and GET, triggers blocking
   updates/deletes, and receipt hashes. Keep
   `VETO_CHART_MEMORY_WRITE_ENABLED=false` until acceptance.
5. Create two disposable QA users and one prospective receipt via a
   **reviewed staging setup**. Never commit JWTs or paste them into chat.
6. Run all tests with an actual repo checkout, then two-account QA:
   ```sh
   npm ci
   npm run test:charts-memory
   npm run test:charts-decision-evidence-v122
   npm run test:charts-intelligence-bridge-v121
   npm run typecheck:charts
   npm run build:charts-render
   npm run qa:charts-owner-isolation-v123
   ```
7. Verify that B cannot read A's record, a guessed ID returns the same 404,
   expired JWT returns 401, logout clears the UI, and a tampered future
   record blocks output. Test anonymous public Paper observer separately.
8. Check actual Chrome, Android/Fold/mobile viewport, OTP real inbox,
   payment entitlement, source availability and support links.
9. Merge only after owner acceptance and successful CI/deploy. Real Trading
   remains closed regardless of these research acceptance results.

**V123 is code + status + test scaffolding, not a live schema migration,
not a new institutional cross-project identity bridge, and not a
production-certification claim.**
