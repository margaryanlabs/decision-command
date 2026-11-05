# VETO Market Memory V1 — prospective evidence receipts (draft)

Branch: `feature/veto-market-memory-v1`, based on V11 PR #705. This is a real
increment to the existing React product and current chart algorithms; no
production deployment, database mutation, or billing change was performed.

## Implemented code

- `src/domain/chart-prospective-memory.ts`: pure, bounded 12-bar issuance and
  outcome contracts. Requires an observed closed-candle series, current status,
  chronological source continuity and real evidence IDs. Issuance must occur
  before the next candle close. Historical Replay cannot generate a receipt.
- `src/lib/chart-prospective-memory.server.ts`: server retrieves fresh
  Hyperliquid OHLCV, independently recomputes AutoCharts, structure, objects,
  and conditional research. It never trusts browser-supplied prices, claims,
  timestamps, probabilities or outcome data. SHA-256 hashes use canonical JSON
  to survive Postgres JSONB field ordering.
- `db/migrations/20261105_v210_chart_prospective_memory.sql`:
  append-only private receipt/outcome tables, ownership columns, nonpublic
  role grants, server role insert-only, RLS and UPDATE/DELETE blocking triggers.
  Database recorded-at time is constrained to precede the next bar close.
- `/api/charts-memory`: authenticated current-slice capture and owner-scoped
  recent history with verified closed-bar outcome readback.
- `/api/charts-memory-assess`: authenticated on-demand 12-bar assessment;
  rereads the issuer's source hash, verifies the last originally observed bar
  against current exchange history, requires complete uninterrupted future
  bars, then inserts outcome rows once. Gaps, revisions and unelapsed horizons
  never become false losses.
- Market Memory panel: record, refresh, review signed receipts, verify an
  outcome; browser-local notes remain separate and explicitly identified.
- Ask VETO historical question: retrieves the user's actual integrity-verified server receipts,
  not retrospective Replay, no invented performance or similarity score.

**Assessment semantics:** Directional activation means two consecutive
future *closed* bars beyond the originally recorded boundary. Invalidation
is checked chronologically. A neutral range is judged by whether all 12
future closes stay strictly within both confirmed boundaries. These are
research-contract outcomes, NOT a profitable trade, direction hit-rate or a
calibrated forecast. Stop-loss/commission/slippage/P&L are not inferred.

## Strictly NOT implemented / not certified

- No automatic background observer, push notification or continuous job.
  Manual `Check outcome` is required after the 12-bar horizon.
- No independent performance sample, market-regime matching, confidence
  calibration, claimed profitability or active LLM model.
- Historical outcome verification now requests the **exact 13-bar interval**
  around the previously recorded observed close, rather than the most recent
  240 bars. Missing, revised, duplicated or unavailable provider history
  abstains, without synthesizing an outcome. Long-term availability still
  depends on the exchange's data retention and must be tested with real API calls.
- No GitHub CI, full React/Nitro build, real end-to-end signed-in test or DB
  migration has been executed in this delivery. Tests are added to
  `npm run test:charts-memory` and `prebuild` but must be run by an executor
  with repository dependencies and Supabase test access.
- SHA-256 + append-only application roles protect ordinary operations but
  are not an external timestamp notarization; a privileged database
  administrator can still change database settings. No absolute immutability
  claim is made.

## Security and rollout hardening — November 5, 2026

- Supabase connector currently reports `veto-decision-command-production`
  (`iabqsmenoiksrnyoxabz`) as `PAUSING`; this is **not** a usable staging DB.
  The separate `promptence-prod` project must not be reused.
- `VETO_CHART_MEMORY_WRITE_ENABLED=true` is now required server-side for
  *all* prospective receipt/outcome inserts. By default, the read endpoint
  remains available when configured, but the Market Memory UI clearly shows
  **read-only** and disables write/check buttons.
- The privileged Supabase URL must be an explicit `https://<ref>.supabase.co`
  origin matching the same verified public authentication project. Mistyped or
  cross-project URLs are rejected without using the secret key.
- A receipt checksum is now bound to the exact `ownerId` as well as its issued
  snapshot and raw evidence; history reads reject mismatched owners or broken
  source/receipt hashes before returning data.
- The SQL schema additionally checks that the issued timestamp is after the
  observed bar, and within 30 seconds after DB receipt time (clock drift guard);
  trigger function EXECUTE is explicitly revoked from browser roles.
- Duplicate outcome submissions have an idempotent verified readback path;
  incomplete sets do not count as successfully assessed.
- No SQL was executed against any connected project.

### Actual validation performed

- **11/11 direct Node tests** succeeded in a small isolated working copy:
  five existing domain-contract tests and six owner-bound receipt-integrity
  tests mirrored from this branch. This does **not** establish that the
  complete repository builds.
- **7/7 security-contract checks** on the exact branch source and migration
  passed in an isolated JavaScript test executor. The whole Node test suite
  still awaits full checkout, dependencies and CI access.
- Earlier isolated source-semantic tests for domain (7) and historical window
  (6) passed, but these are not end-to-end API or SQL execution tests.

## Additional validation performed in this continuation

- **7/7** pure prospective-contract test cases, **6/6** exact-window source
  test cases, **5/5** static security-contract checks passed in an isolated
  JavaScript runtime after mechanically stripping TypeScript-only syntax from
  the **actual GitHub branch files**. These checks are useful but are not
  a substitute for direct Node/TanStack tests, full build, CI or database QA.
- GitHub Actions continues to show workflow `startup_failure` before test
  jobs start; this does not certify the branch.
- Historical Ask VETO now explicitly refuses unsupported similarity and
  accuracy claims, and reports when it searched only the latest 20 receipts.
  Server history reads verify receipt hashes before returning data.
- Production database and existing V11 deployment remain unchanged.

## Operator checklist — DO NOT apply to production implicitly

1. Review the stacked branch and conduct owner/privacy/security review.
2. Reconcile the SQL in `db/migrations` with the deployment pipeline (the
   project also has `supabase/migrations`). Do not run the same SQL twice
   or assume `db/migrations` auto-applies.
3. Apply the reviewed migration to an isolated staging database, inspect RLS
   and grants. Supabase's post-Oct-30-2026 Data API defaults require explicit
   grants; this SQL grants only server `service_role`.
4. Configure `SUPABASE_SERVICE_ROLE_KEY` **server side only** and confirm
   `SUPABASE_URL` equals the exact `VITE_SUPABASE_URL` auth project.
   Never prefix secrets with `VITE_` or copy them into a client, screenshot
   or GitHub comment. Enable `VETO_CHART_MEMORY_WRITE_ENABLED=true`
   **only on approved staging** after schema grants, security and runtime
   checks pass. Leave it absent/false in production until release approval.
5. Run `npm run test:charts-memory`, `npm run typecheck`,
   `npm run build`, then browser & physical mobile tests.
6. Verify endpoints: unauthenticated GET/POST must return 401; client-supplied
   price/evidence/time must return 400; missing secret or DB must return 503,
   never local/mock success. Authenticated owner must not see another owner's
   receipts. Repeating a source snapshot must produce an idempotent conflict.
7. Assert database UPDATE/DELETE fail for application and service roles,
   RLS and explicit grants are correct, and a malicious source replay cannot
   insert a previous outcome. Verify 12-bar outcomes against a recorded fixture.
8. Add per-user rate quotas and retention/export/deletion policy before an
   external release. Connect active LLM only behind authorized read tools.
9. Deploy a non-production preview from the exact new branch commit after
   hosting account limits are resolved. Do not represent the older Render
   V10 preview as this code.

## Recommended next iterations

P1 delivered in code: exact historical-window exchange retrieval with
revision/gap checks. Isolated testing passed, live provider retention has not
been verified.
P2: scheduled outcome observation + transparent censoring, idempotent
retries and operational metrics.
P3: minimum-sample and independent-period performance gates, separate
market-regime similarity and Ask VETO grounded historical comparison.
P4: API-model integration with privacy, usage caps and evidence-bound tools.
