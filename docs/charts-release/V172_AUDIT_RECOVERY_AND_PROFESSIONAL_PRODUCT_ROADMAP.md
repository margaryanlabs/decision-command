# VETO Charts — audit recovery, technical checkpoint and professional product roadmap
**14 Nov 2026 | Development only. NOT APPROVED FOR PRODUCTION.**

## Fixed production identity
- Render Labs service: `veto-charts-live` (`srv-dbqctpl6e07s73eri20g`)
- Canonical domain: `https://vetointelligence.com`, remains attached to this service.
- Production branch: `release/veto-charts-v134-production-candidate-20261111`.
- Last known good live SHA on audit day: `1ea4a2627e9bb4b348eb5c40fc65479031a37d4f`.
- Working branch: `qa/veto-charts-audit-fixes-20261114` (starts at the exact SHA above).
- Account UX branch `feat/veto-charts-account-workspace-review-20261114` **is merged into this QA branch for review only**; the original branch is retained for history. No account update was sent to production.
- Production autoDeploy is OFF. Do not deploy, change DNS, activate new signups or enable payments without explicit approval.

## What Work completed before its limit
1. Independently progressive market catalog; per-source state and partially available HIP-3.
2. Browser/fixture test stabilization for multi-venue catalog.
3. Candle UTC-boundary refresh; stale/fetched age distinction; stalled websocket recovery and bounded MID quote polling.
4. Tests for the affected provider and stream paths.
Three commits: `af0e6da9`, `1d6699b5`, `9ce91200`.
**None of those commits passed GitHub Actions:** associated runs reported `startup_failure`; this is not proof that code tests failed or passed.

## Continued here after Work's limit
1. Correct P0 percentage mislabelling: previous UI showed a 20-bar regime return as the latest candle return. `analyzeAutoChart` now explicitly supplies `closeToOpenPct`, `closeToPrevClosePct`, `regimeReturn20BarsPct`; the legacy 20-bar `lastChangePct` remains for internal compatibility. Terminal header and VETO NOW use exact last-bar open-to-close; source receipt discloses all three windows and withholds values on stale/source error.
2. Add deterministic reference regression based on verified Binance sample: O=66,755.91, C=67,165.42; one-bar move ~+0.6134%, NOT ~+8.99% over the longer period.
3. Add initial `VETO Opportunity Scanner` deterministic research core and tests: source/candle freshness, market identity, contiguous closed bars, breakout over previous N highs, EMA20/EMA50 trend alignment, relative volume, ATR bounds, explicit WAIT/UNAVAILABLE, separate venue identities. No order routing, alerts, UI, provider scan scheduler, or profit prediction.
4. New scripts: `npm run test:charts-price-integrity`, `npm run test:charts-opportunity-scanner`; scanner tests included within `npm run test:auto-charts`.

**Test status:** Tests were authored; there has been NO independent execution, typecheck, visual browser QA, sandbox user test, or successful GitHub Actions run in this resumed session. Do not mark any changes production-ready until executed and reviewed.

## Additional P0/P1 implementation checkpoint — 14 Nov 2026
**Development branch only; none of the following is live.**

- **M01:** Added a deterministic five-timeframe percent test matrix (5m/15m/1h/4h/1d), exclusion of forming bars, explicit candle / previous close / 20-bar return labels, and a recorded +0.6134% BTC regression. Historical regime consumers retain their separate longer-horizon return.
- **Scanner prototype:** Added source receipt integrity (the last closed candle may not postdate fetch time, the last close must match analysis.latestPrice). Exact scanner source was exercised with controlled mocked data (CANDIDATE, WAIT, unknown venue freshness, mismatched price, earlier receipt, gaps); this is NOT live-provider integration or a TypeScript project build.
- **E01 Eye Lite:** Reworked server to return the valid market tape before optional 24h realized volatility, with bounded async enrichment and a single client follow-up. Time-limited last-good fallback (180 seconds) preserves the original exchange observation timestamp, has explicit upstreamStatus, and is labelled cached/stale in UI. No artificial quotes or forecasts. Its source code was executed with a controlled mock provider: first tape before volatility, fallback with original timestamp, final expiration to UNAVAILABLE. Browser QA is still pending.
- **S01 isolated-owner QA:** New read-only `scripts/veto-charts-two-owner-rls-qa.mjs`, exposed via `npm run qa:charts-owner-isolation`. It requires two distinct verified test JWTs, accepts only dedicated Charts Supabase, proves both have their own profile, then attempts cross-owner SELECT for seven owner-scoped tables plus service-only billing events and anonymous access. Do NOT log or commit JWTs. A simulated REST fixture passed and correctly detected a fabricated cross-owner leak, **but no real two-owner test has yet passed**.
- **R01:** Latest GitHub Action shows `conclusion=startup_failure`, `path=BuildFailed`, and **zero jobs**; the tests did not execute. A missing runner/job cannot be represented as a passing CI. The repository owner must check GitHub Actions plan/billing/repo policy before release; this is NOT a product unit-test failure.
- **Supabase read-only audit:** Billing orders, memberships, notifications and entitlements have owner-scoped SELECT RLS. Billing events are service-only. Three anonymous-public `SECURITY DEFINER` Paper RPCs are flagged by generic advisors; their inspected implementations constrain public runs and private owner checks. Do not revoke those functions blindly; certify with real A/B identity tests first.
- **New single-command QA:** `npm run qa:charts-audit-p0` runs Charts typecheck, percent/scanner/Eye Lite/provider/recovery/stream and commerce unit suites. **This gate has not completed successfully** due missing runnable GitHub CI. The real-owner RLS command is separate and requires explicit test tokens.

**No production merge, Render deploy, DNS edit, merchant activation, signup opening, or institutional Supabase access was performed.** Account changes are included ONLY in the draft QA PR, and still require real visual acceptance.

## Account and scanner integration — approved for review, not for release
- **Account branch integrated:** exact changes from `feat/veto-charts-account-workspace-review-20261114` were merged into this QA branch as a two-parent commit. The former branch is retained for history. The production account still displays its previous UI until an explicitly approved deployment.
- **Private overview cleaned:** removed Founder Welcome, Foundation/Founding Circle upsell, repeated free-plan cards and authenticated-user technical access warnings; compact overview now points to saved markets, Paper, Watch and Journal. Payments and membership history are accessible from a separate account tab. No billing server function, entitlement RLS, SMTP, or signup policy changed.
- **Account login cleaned:** reduced existing-account restriction to one simple customer-facing line and replaced purple social login colors with neutral graphite. Synthetic QA banners remain visible only in isolated synthetic QA, not as part of the authenticated production dashboard.
- **Account contracts exercised:** three V172 static source contract tests were executed directly against the actual combined GitHub source and passed. Still awaiting end-to-end React render/build, Fold mobile screenshots and authenticated A/B acceptance.
- **Opportunity Scanner proof-only extension:** candidate evaluation can research both long breakouts and short breakdowns, with optional LONG/SHORT/BOTH filter, ATR/volume/trend constraints, explicit WAIT/UNAVAILABLE, without any order routing. Six controlled source-level scenarios passed (long, short, wrong requested side, missing source, invalid filter). No broker integration, strategy PnL claim, or screen promised.
- **Parallel chat coordination:** other concurrent Charts development must remain in its own branch until commits, diff and tests are compared to this exact QA commit. Do not copy entire independent branches over the account or data engines blindly. The known separate `qa/veto-charts-audit-20261113` and market candidate branches are NOT automatically merged.

## Scanner evidence hardening and trader explanations — 14 Nov 2026
- The entire contiguous closed-bar prefix (up to 240 bars) is validated before allowing an opportunity candidate, including history that feeds EMA50 but is older than the breakout lookback. Tests reject forged older gaps, invalid OHLC, and oversized evidence.
- Research candidates now cover both source-verified long breakouts and short breakdowns with independent EMA20/EMA50, volume and ATR checks; `side` may be LONG, SHORT, BOTH. Not an execution signal or guarantee of profit.
- Pure RU/EN translation of all 13 scanner reason codes was added in `src/domain/veto-opportunity-explanation.ts`; user-facing statements explicitly describe WAIT, stale/invalid evidence and why a candidate is not a trade recommendation.
- **Targeted isolated execution:** 22/22 actual closed-candle and scanner test callbacks passed when the exact GitHub source was evaluated with TypeScript annotations removed in the assistant's isolated JS environment. Another 3/3 account static contract callbacks passed. These are **not** `npm run`, TypeScript compilation, real-provider tests, browser QA, payment QA, or production authorization.
- GitHub Actions is still showing `startup_failure` with zero jobs; do not promote this draft until a genuine runner completes `npm run qa:charts-audit-p0` and the other required gates.

## Continued research-to-risk integration — 14 Nov 2026 (QA only)
- Hardened Scanner instrument identity: Binance `BINANCE:SPOT:*` / `BINANCE:USDM:*` IDs must match the catalog; Hyperliquid native, `@spot`, `PURR/USDC` and HIP-3 `dex:coin` preserve source identity. Added 14 valid/invalid venue-ID fixtures. This scanner is still NOT a live-scheduled market search service.
- Added `src/domain/veto-research-plan.ts`: a read-only Decision/Risk review that composes the existing `tradeRiskBudgetPreview` with verified Scanner output. The user explicitly supplies hypothetical entry, invalidation, equity, risk limit and optionally fees; no execution price is inferred from the last closed candle. WAIT/UNAVAILABLE, stale source/bar, missing cost assumptions and wrong-sided stop fail closed. It never authorizes an order, personal portfolio change or Paper Bot execution.
- Added `tests/veto-research-plan.test.mjs` with 8 cases and registered it in Scanner + AutoCharts test commands. Source-level functional smoke executed against the actual GitHub planner, risk math and explanation modules with TypeScript annotations stripped: 7/7 controlled state checks passed (including stale closed-bar forgery).
- Full npm/TypeScript project gate is still **NOT VERIFIED** because GitHub Actions jobs do not start (`startup_failure`). No deployment, domain/DNS move or billing activation has been carried out. Do not present isolated source probes as passing CI.

## Competitive target (do not promise universal superiority)
Do not attempt to replicate every feature of TradingView or TrendSpider. Target an identifiable niche: independently trading BTC/ETH/SOL crypto perpetuals on 15m–4h horizons, who need reproducible decisions, clear WAIT/NO TRADE reasons, explicit source identity, risk budgets, forward paper observations and review of their own outcomes.
An AI narrator, arbitrary signal accuracy percentages or a cosmetically advanced scanner are not differentiators.

## Completion order and release gates
### Gate P0 — factual market data (must pass before feature UI)
- Run unit/contract tests above, Work market tests (catalog with 451, 429, timeout, partial HIP-3, Binance Spot succeeds independently), TS typecheck, SSR smoke and actual multi-source browser checks.
- Verify last-bar percentage for Spot, native perp and HIP-3 across 5m/15m/1h/4h/1d; never show a twenty-bar return as a candle change.
- Verify stale/failed source cannot show an apparently fresh last price or approved trade.
- Verify reconnect does not carry CVD or liquidity evidence across broken sessions.
- Measure source-specific time-to-first-closed-candle and cold/warm latencies.

### Gate P0 — accounts, billing and CI
- Restore GitHub Actions startup permissions/runner/workflow coverage for the EXACT SHA.
- Two real Charts identities A/B, verify A cannot access B's private rows; no Intelligence DB use.
- Test NOWPayments sandbox signed IPN, backend verification, idempotent entitlement, refund/expiry/recovery before toggling production merchant flag. Render paid instance decision based on observed reliability.
- New signup and merchant flag remain disabled until gates accepted.

### Gate P1 — professional research workflows
- **Opportunity Scanner v1:** connect the deterministic core to a source-verified bounded batch of markets; instrument/venue IDs, provider age, independent caching; clear reasons and one-click opening of the same market/TF. Measure coverage, 429 limits and actual false positives. User must approve any UI layout before changing existing chart.
- **Smart Alerts v1:** source-aware, deduplicated cloud watch on user-specified conditions; ensure no phantom alerts on stale data; delivery audit and unsubscribe.
- **Decision Desk/Risk:** one verified case with condition, invalidation, risk budget and explicit WAIT; no fake probability; persist evidence/time, signed source identity and per-user isolation.
- **Paper / Journal / Outcome:** verify post-decision executable quote, costs, slippage policy, ledger reconciliation, and personal audit trail. Separate public demonstration from private performance.

### Gate P2 — professional depth AFTER real user validation
- No-code rule builder shared by scanner, alerts, backtests and paper; deterministic code + explainable rules.
- OOS/walk-forward/backtest with cost sensitivity and baseline; expose uncertainty.
- Derivatives context funding/OI/depth/CVD per entitled source, clear unit/time/region/licensing.
- AI copilot may construct inspectable rules and evidence summaries, but not manufacture signals.

## Acceptance/release discipline
1. NO more feature lists presented as working product.
2. One working branch / draft integration PR; all files diffed against production. The previously separate account UX source is now included in this draft, but the production account stays unchanged.
3. No changes to Render production/DNS or Supabase Intelligence; no prod secrets in preview.
4. Record exact test commands and SUCCESS logs, browser mobile Fold checks, user approval of screens.
5. Only on explicit user "deploy": merge exact reviewed SHA, manually deploy existing `veto-charts-live`, verify canonical domain and API, retain last-known-good rollback.
6. Commercial test before further expansion: talk with target traders, then a limited paid pilot. 10k subscribers at $49 is an ambition, not a guaranteed business outcome.
