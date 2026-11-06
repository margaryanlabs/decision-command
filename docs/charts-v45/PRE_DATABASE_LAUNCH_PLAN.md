# VETO Charts V45 — pre-database launch plan

Status: implementation and checklist, NOT production-certified.
Date: 2026-11-06. Branch: feature/veto-charts-v45-launch-readiness-20261106.
No database, billing or production mutation in this delivery.

## Shipped in code on this branch

- Dedicated bilingual RU/EN Terms, Privacy Policy, Financial Risk Disclosure
  and Support at /terms, /privacy, /risk-disclosure and /support.
  Plugin policies at /plugin/terms and /plugin/privacy remain separate.
- Charts footer and mobile More link to the Trust Center; the full TanStack
  router and the isolated Vite review both render the same legal content.
- Explicit draft/effective date; no fictitious legal entity, jurisdiction,
  registered address, paid subscription, guaranteed outcome or compliance claim.
- Signup checkbox starts unchecked and is required before submitting the
  Terms flow. No server-side assent receipt yet: this is a P0 release blocker.
- Optional product analytics now OFF by default until explicit opt-in, and
  opt-out removes local optional event history and session identifier.
- Browser-only Charts data raw JSON export and two-step, exact-key deletion;
  account, cloud receipts, other products and analytics permission unaffected.
- Physical deep-link HTML copies and explicit Vercel rewrites, with preview
  robots noindex/nofollow; Node source checks and Chromium tests integrated
  into the release QA scripts.

## Existing Market Memory, already in repo but not deployed by V45

- User sessions: src/lib/supabase-auth.server.ts / src/routes/auth.tsx
- APIs: src/routes/api.charts-memory.ts and api.charts-memory-assess.ts
- Backend: src/lib/chart-prospective-memory.server.ts
- Isolated review SQL: db/migrations/20261105_v210_chart_prospective_memory.sql
- Existing details: docs/charts-market-memory-v1/README.md

Current server recomputes source OHLCV and prospective hypotheses; it does not
trust the browser's alleged prices or historical timestamps. The schema uses
server-only roles, ownership checks, RLS, append-only trigger protections.
The scope for issued prospective server receipts remains BTC/ETH/SOL; user
local observations and read-only chart browsing support more Hyperliquid IDs.
The issuer does not claim predictive accuracy, profitable trades or complete
24/7 monitoring. The migration has NOT been applied here.

IMPORTANT: .env.example prefers SUPABASE_SECRET_KEY, but current memory
readConfig() accesses SUPABASE_SERVICE_ROLE_KEY. Never assume a new sb_secret
key can be passed as a Bearer JWT. Validate auth and credential API behavior
in staging before changing the adapter. Never commit secrets or expose any
service-role credential with a VITE_ prefix.

## Provider choice: Supabase vs Neon

**Supabase staging is the shorter integration for the CURRENT repository.**
Supabase JS, authentication, PostgREST and Supabase-specific service roles
already exist. Establish an isolated VETO staging project, not any old
paused production project and not Promptence infrastructure.

Supabase staging tasks:
1. Create an isolated project and verify region, billing, legal ownership.
2. Configure VITE_SUPABASE_URL and public publishable key for that project.
3. Configure private server credentials through hosting secret storage;
   verify server auth project identity matches the client project.
4. Audit migration order across db/migrations and supabase/migrations.
   Apply reviewed v210 ONCE to staging only; inspect role grants and RLS.
5. Test unauthenticated/expired JWT, wrong-project token and cross-user
   receipt access denial, conflicting duplicates, append-only constraints.
6. Keep VETO_CHART_MEMORY_WRITE_ENABLED absent/false until reviewed staging
   tests and rollback/recovery procedures pass.
7. Verify signup email, recovery, allowed redirect origins, consent records,
   auth revocation, rate limits and own-user privacy operations.

Neon tasks:
1. Supply a separate real identity provider; Neon Postgres is not Auth.
2. Rewrite server data access from Supabase PostgREST to parameterized
   server-only PostgreSQL calls with pooled connections and verified users.
3. Adapt all grants/RLS/service_role references in v210 to actual Neon roles,
   and retest ownership and append-only behavior. Do NOT run existing
   Supabase SQL unchanged.
4. Confirm backups, regional residence, migration ownership, rate limits,
   TLS and operational budget. Do not create an ambiguous dual source of truth.

## P0 release gates before outside users

- [ ] Host billing / GitHub Actions startup_failure resolved so jobs run.
- [ ] EXACT HEAD passes npm ci, npm run build:charts-render,
      npm run test:charts-launch and npm run qa:charts:production.
- [ ] Real Chromium 390/1440px and physical Android tests pass, including
      privacy choices, chart navigation, unknown markets and all legal links.
- [ ] Direct /terms, /privacy, /risk-disclosure, /support load on actual host.
- [ ] Operator provides verified legal entity name, registration/contact
      address, governing jurisdiction and applicable consumer policy.
- [ ] Qualified legal review checks financial-research notices, age policy,
      copyright/third-party market data, consumer and privacy laws.
- [ ] Data map, legal basis, processors, transfers, retention/deletion
      policy, DPA and data subject request process documented and staffed.
- [ ] Explicit acceptance-version timestamp is stored per account; signup
      acceptance is never confused with marketing/analytics permission.
- [ ] Server erasure/export request workflow is reconciled with append-only
      prospective receipts. Browser deletion alone is insufficient.
- [ ] If payments are ever added, disclose merchant, terms, taxes, renewal,
      cancellation, refund/payment terms and real checkout processor.
- [ ] Rate limiting, RLS, owner-bound API, backup restore, error alerts,
      incident response, support contact and staged rollback all verified.
- [ ] Watch remains labeled in-page only until real 24/7 worker and push QA.
- [ ] No fake all-crypto coverage, profitability, execution or AI certainty.

## Competitive benchmark to prove in a closed beta

Positioning: "The chart that explains WHY a level exists and remembers
WHAT happened next." Do not compete on claims that TradingView charting
functions are missing. Benchmark measured workflows:
- Explain a drawn line from exact confirmed source candles and timestamps.
- Reconstruct a historical slice without future-data leakage.
- Capture and later inspect a genuinely prospective receipt.
- Detect partial/stale sources without displaying synthetic prices.
- Obtain the answer in fewer steps with higher source confidence.

Start with 10–20 research-only testers, no custody/live trade execution.
Measure onboarding completion, reproducible user errors, time to evidence,
replay causality, release reliability and retained real user feedback.

## Work order after a paid database is connected

1. Resolve CI/host runtime first, freeze one QA source commit.
2. Legal operator identity and retention decisions; approve data map.
3. New isolated staging project, secrets, migrations and test identities.
4. Verify Auth, owner isolation, receipts and outcome evaluation in staging.
5. Implement server data requests and accepted-Terms version receipts.
6. Run negative/security/performance/physical Android QA on that staging.
7. Closed beta, then independent go/no-go decision for public and payments.

DO NOT merge V45 directly into main or treat draft legal pages, a READY
static preview or source-only tests as production/legal certification.

## V45 cloud build diagnostics (ACTUAL results, not projections)

- Real Vercel commit 76c678f passed TypeScript and 257/258 native AutoCharts tests.
  The sole failure: tests/charts-market-source.test.mjs cannot resolve the
  Vite-only @/domain/veto-market-catalog import from market-intelligence.ts.
  Changed that source import to a relative .ts path and added a regression test.
- Real Vercel commit 04c3264 then ran 264 native AutoCharts tests: 263 passed.
  The remaining failure was a V10 preview contract expecting a direct JSX root.
  V45 intentionally uses the real VetoChartsExperience as the routed page so
  that legal documents do NOT mount a background chart. Updated the contract
  to require the actual routed component, VETO legal pages, and no mock feed.
- Neither correction is proven by a successful exact-current-head cloud build.
  Github Actions still reports startup_failure before any jobs execute.
  Vercel builds may be blocked by the account build-rate limit.
- Isolated V8 source checks confirm repaired relative imports, route references,
  the consent gate and exactly scoped browser export/deletion. They are not
  native TypeScript, Chromium or real Android results.
- Homepage legal/support links and preview Referrer-Policy and Permissions-Policy
  headers have been added. Optional product analytics now clears pre-consent
  local history on upgrades where affirmative consent is absent.

Next: obtain a successful exact-HEAD native build; run full Chromium and
physical Android QA; approve legal operator identity and cloud retention;
then connect an isolated staging DB, verify Auth, RLS and the server-side
accepted-Terms version receipts before enabling live customer accounts.
