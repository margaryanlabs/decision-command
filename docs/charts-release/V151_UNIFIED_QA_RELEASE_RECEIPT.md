# VETO Charts V151 — integration receipt and guarded release checklist

Recorded 2026-11-13. **Candidate only; not production-certified.**

## Source and scope
- Production consumer baseline: `release/veto-charts-v134-production-candidate-20261111` at V135 / newer Eye V6, Academy V148.
- Candidate: `release-candidate/veto-charts-unified-v151-20261113`, built on the newest stacked V150 + Eye carbon-tape PR #795.
- GitHub review: PR #796, draft; old V147 PR #791 must not overwrite this candidate.
- Real public consumer Render service `veto-charts-live` was not changed by this integration.

## Integrated in code
- Latest Eye Lite V6 + carbon-black selection, observed markets (up to 60 validated Hyperliquid contracts), news-source evidence, honest unavailable states.
- Community: 34 additive modules/files from the latest trust/safety line, including tags, moderation, threaded comments, snapshot capture, schema source and tests.
- Commerce: 44 additive files and 10 modified billing/account/API guards, including isolated one-time NOWPayments handlers, separate customer ledger and founder onboarding, source SQL and tests.
- Obsidian Glass: 4 additive assets, SSR/static Charts-only guard and mobile-safe style.
- Unified static and file-route entrypoints for /veto-charts, /eye-lite, /community, /community/moderation, /pricing, /billing, /academy, /account, login/register and legal.
- Latest consumer account remains intact with desktop/Fold links for Community and pricing; Charts→Community share button captures actual observed SVG only when READY, never synthetic past fills.
- Commerce is **disabled** (QA env `VETO_CHARTS_PAYMENTS_ENABLED=false`), institutional billing remains separate.

## GitHub and Render QA
- Isolated QA Render static site `veto-charts-v151-unified-qa` (auto-deploy disabled):
  https://veto-charts-v151-unified-qa.onrender.com/
- Initial build failed genuine TS2783 duplicate response property from imported Commerce; fixed at source.
- Second build passed TypeScript but failed five previously rigid assertions on older route adjacency / CSS stylesheet order; tests were fixed to validate all required routes, style scoping, payment routes and safety logic without requiring old layout order.
- Deploy `dep-dbrbncjtqb8s73e3hdqg` from commit `484848349c3c88fd6a25046f38ddfb9a3fdf291a` is **LIVE**: configured TypeScript, Charts typecheck, V151 Node source tests and static Vite build completed.
- Post-QA chart-evidence integration test and this document require one further build on their final SHA before claiming acceptance.
- Do not treat static QA as SSR Auth, database, billing, full mobile Chromium or physical Fold evidence.

## Consumer Charts Supabase — verified READ ONLY
- Project `veto-charts` in separate LABS2 workspace, healthy.
- History contained 8 applicable Community and billing migrations; no migrations were reapplied during V151.
- Community: original RLS social, moderator trust/safety, threaded replies, chart snapshots and research tags.
- Billing: atomic one-time settlement, refund revocation and founder idempotent mail ledger.
- Security advisors report warnings for exposed SECURITY DEFINER functions (some public Paper observers are intentionally readable) and informational RLS enabled-without-policy protected tables. The SQL bodies/privileges, owner A/B and public projections require final security review before full launch.
- DO NOT enable merchant webhook with current public static site: browser/static deployments do not provide the authenticated server payment API.

## Mandatory outstanding gates / blockers
1. Verify all code on an **immutable final SHA** via TypeScript, Vite and Nitro SSR build plus applicable suites.
2. Real browser routing, source freshness, WebGL and screenshot capture on phone/Fold and desktop; RU/EN and touch-safe overlays.
3. Two independent Charts Auth accounts (OTP delivery, redirects, session restore, logout), owner A/B private Paper/Journal/Community storage/permissions and moderator approval.
4. Exact RLS/SECURITY DEFINER grants and no leakage of other owners' Paper/Community records, private attachments and signed URLs.
5. Paper forward-only server audit traces, costs/slippage and no fabricated green results; live trading remains disabled.
6. Actual merchant testing after credentials provided: server-only API, signed NOWPayments IPN, independent status reconciliation, duplicate/refund/partial handling, entitlement enforce, expiry/renewal and customer terms.
7. Confirm live Render Node service domain and callback routing; establish immutable previous SHA and rollback, observe logs after promotion.

## Release decision
**NO-GO for live / DNS / paid transactions today until those external gates pass.**
Preview may remain visible as a clearly identified source-backed QA showcase, with no fake Auth/payment readiness claims. Safe feature-specific release can occur when individually verified.
