# VETO Charts V179 — Server-paid tier policy and Paper RPC hardening gate

**14 November 2026 — review candidate; NOT production-ready.**
Charts project is separate from institutional VETO Intelligence.

## Actual changes in PR #809

- `src/domain/veto-charts-tier-access.ts` centralizes the real `FREE`, `PLUS`, `PRO`, `RESEARCH` business taxonomy, without changing listed prices. Mandatory data-source, stale/WAIT and baseline risk disclosures stay free.
- `src/lib/veto-charts-tier-access.server.ts`: server-only membership evidence lookup. Reads `public.vc_billing_memberships` and legacy `public.vc_entitlements` from the **existing Charts-only billing server client** with exact `user_id`, never client-supplied plan or unverified JWT metadata.
- Current unexpired membership `active` or `cancel_at_period_end` gives the tier; `revoked` overrides old legacy grants; expired, invalid, foreign-user or unknown states confer nothing. Existing active legacy Pro grant is recognized. No `RESEARCH_API_FUTURE` entitlement can be granted because Research is unavailable.
- Any service configuration, DB lookup or network failure returns **`UNAVAILABLE`**, not a paid access grant. The code does not require NOWPayments charge acceptance to be ON to verify a previously paid term.
- The existing owner-authenticated `/api/charts-research` and `/api/charts-followup` now demand server-confirmed **Pro** before invoking price provider requests, signing, or future captures. An unpaid signed-in user gets 403 `PLAN_REQUIRED`; entitlement system failure returns 503 `MEMBERSHIP_UNAVAILABLE`.
- The existing `/api/charts-memory` preserves its original V120 receipt/history read on Free, but withholds **only V176** expanded research memory unless an unexpired Pro grant is verified. Stale/disabled research flags still fail closed. UI displays RU/EN Pro and unavailability notices, not fake data.
- `tests/veto-charts-v179-tier-access.test.mjs` and `npm run test:charts-v179-access` are included in the full release QA / GitHub Actions.
- Actual local Node 22 source-identity check: pure V179 module's Git blob **`10e7320b891658b7d8c05356307594b55fd28c61`** was verified, `tsc --strict --noEmit` passed, 11 independently authored Node test groups passed (including 200 expiry-boundary fixtures). An independent code-mode replay of the exact GitHub TypeScript source passed 233 scenario assertions. These are **not** full SSR/browser E2E, test-owner A/B verification, or CI.

## Database evidence checked read only

No DB writes or migration application.

| Table | Fields verified | RLS | Access |
|---|---|---|---|
| `public.vc_billing_memberships` | `user_id uuid`, `plan_code text`, `status text`, `active_until timestamptz` | ON | `anon SELECT` denied; `authenticated`/service role SELECT allowed subject to RLS |
| `public.vc_entitlements` | `user_id uuid`, `tier text`, `active_until timestamptz nullable` | ON | Same access pattern |

Read-only policy inspection additionally confirmed **both** tables deny
`authenticated` INSERT, UPDATE and DELETE; service role retains write
privileges; both authenticated SELECT policies filter
`(SELECT auth.uid()) = user_id`. These are strong static owner boundaries,
but not a substitute for logged-in owner A/B requests.

These metadata/grant checks **do not prove actual multi-owner isolation**; require A/B authenticated tests and RLS policy inspection.

## Research checkout fails closed until catalogue availability is approved

`src/lib/veto-charts-billing.server.ts` has an additional **server-side**
guard: new `RESEARCH` checkout requires **both**
`CHARTS_PLANS.RESEARCH.available===true` **and** the dedicated
`VETO_CHARTS_RESEARCH_ENABLED=true` operational flag. The catalogue
currently has `available:false`, so flipping a Render environment variable
alone can no longer sell this future tier. Historical receipt verification
and already recorded orders were intentionally left unchanged.
The V179 regression suite explicitly checks this interlock.

## Critical P0: Paper Bot is not yet a paid-boundary

The current public `veto_chart_paper_control` SQL function is `SECURITY DEFINER` and
executable by `authenticated`. It uses `auth.uid()` for owner identity and checks
at most **3 simultaneous RUNNING agents** and **30 total agents per owner**;
**it does not check membership**. Its frontend calls
`supabase.rpc("veto_chart_paper_control", ...)` directly, bypassing SSR research gate.

**Therefore a React hide-button or SSR-only paid guard is NOT commercial security
for Paper Bot.** Even if pricing copy says Free demo / Pro unlimited, current
`START/RESUME` database rules do NOT enforce a 3-closed-trade Free trial;
an active free agent can continue generating paper ticks and fills.

### Required staging-only safe design

1. Before `START` or `RESUME`, database owner-context code must check the actual
   same Charts project membership/legacy paid term, not browser tier. Preserve
   `auth.uid()` owner comparison; do not grant Pro based on `user_metadata`.
2. Free demonstration: decide exact unit *before* implementation (recommended
   **3 server-recorded completed virtual trades per owner, not 3 bots or 3 ticks**).
   Enforce across all runs with a durable owner counter/transaction lock.
   Existing and restarted agents must not bypass via repeated `START`.
3. Worker `list` and `record` must honor trial exhaustion/paid expiry even if
   an agent started earlier. If a virtual position remains OPEN, **allow
   valuation/protective CLOSE first; never strand virtual exposure**.
4. Keep quota ledger owner-RLS and worker RPC grants internal; no phantom fills,
   no backfilled trades, no schema writes in this PR.
5. Stage separate two-owner A/B, expired/refunded/cancelled, legacy, refund,
   race/replay and risk-halt-open tests on disposable Charts-only staging.
6. Only after server DB/worker checks pass may pricing label the Pro Paper Bot
   and Free 3-trade demo as enforced, and only then enable paid access.

## Release verdict

**BLOCKED.** The three scoped SSR read/compute surfaces now have a
server-paid boundary; the direct Supabase Paper RPC and all other paid features
are **not yet covered**. The Research tier is not available. Merchant activation,
production migration, institutional database and actual trade execution unchanged.
