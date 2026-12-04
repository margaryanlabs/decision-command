# VETO Charts — PR #805 × PR #806 integration gate
**2026-11-14. Design/development checkpoint only. NO MERGE OR PRODUCTION DEPLOY.**

## Integration snapshot staged — 14 Nov 2026
- Review-only integration branch: `integration/charts-audit-research-v174-review-20261114`.
- Parent: PR #805 HEAD `0229b5821c9aa63a89f2421773bcd28e64bbbb49`.
- Parallel research source: PR #806 HEAD **frozen at** `0da86eb8c781fb2a81b2525a5dce000cf8b2f5c5`. PR #806 may continue evolving elsewhere; do not silently import later commits.
- Added 33 previously absent V168–V174 research / SSR / HMAC / test / documentation files by content SHA from that exact source commit. No shared file overwritten in the staging step.
- Manually reconciled ONLY `veto-charts-experience.tsx` (lazy V169 desk in two scoped contexts, retaining source/candle fixes) and `veto-charts-v140-paper-chain.tsx` (owner-only local evidence comparison). Do not use automatic branch merge for these files.
- Added `tests/veto-charts-v174-unified-integration.test.mjs`, `npm run test:charts-decision-research` and one complete gate `npm run qa:charts-integration-v174`. The gate comprises prior Work P0 tests, 14 decision-research/contract files, and full application typecheck.
- All checked relative/alias imports of 18 focus components and research modules resolved against the new integration tree. Four focused integration source contract callbacks passed in isolated V8. **No npm install, TypeScript build, SSR/browser QA, real two-owner auth test or signed merchant test has completed.**
- Both PR #805 and #806 remain drafts, production unchanged. The server research flag stays OFF unless the user later authorizes a dedicated staged QA environment. This branch is **NOT** ready for merge to production.



## Source of truth and current topology
- Canonical live service: Render Labs `veto-charts-live` / `vetointelligence.com`. Do not add a second production service or reconfigure DNS.
- Current production candidate: `release/veto-charts-v134-production-candidate-20261111` at `1ea4a2627e9bb4b348eb5c40fc65479031a37d4f`.
- Work audit + account QA: **draft PR #805** (`qa/veto-charts-audit-fixes-20261114`), based on the live release candidate. Scope: independent market catalog loading, candle/stream reliability, exact return labels, Eye Lite, Scanner / deterministic WAIT / Risk Budget, and restricted account UX.
- Parallel Strategy/Decision development: **draft PR #806** (`feature/charts-v168-decision-protocol-20261114`), based on **different** V155 release candidate `86b99f0640ee2104e4d5d55d5a77e5c9c004a94e`. Scope: V168–V173 strategy research, source passport, Research Desk, read-only owner server crosscheck and optional owner-bound HMAC stamp.
- Both PRs are draft. Neither is a tested full release, and neither should be merged independently into production.

## Confirmed code-level overlap
| Path | #805 | #806 | Integration rule |
|---|---|---|---|
| `src/components/charts/veto-charts-experience.tsx` | Source/candle percentage labeling, market source loading fixes | Adds V168 Strategy Research component / route entry | **Manual 3-way reconciliation required**. Preserve V134+V155 existing chart behavior, Work source fixes and parallel Research Desk entry. No old chart restoration. |
| `src/components/charts/veto-charts-v140-paper-chain.tsx` | Not changed by #805 | Read-only comparison entry | Carry forward separately, verify owner/session, no simulated ledger links. |
| `src/data/market/*`, `src/domain/auto-chart-analysis.ts` | Market-reliability fixes | Uses own V169 research source validation modules | Ensure identities, closed-bar semantics, clock and provenance are compatible; no mixing Binance Spot, USD-M, HIP-3, HL native. |
| `src/domain/veto-opportunity-scanner.ts` / `src/domain/veto-research-plan.ts` | Source-verified Long/Short research, WAIT & hypothetical Risk Budget | Separate 1D/4H V168 protocol research | Keep logically separate until same evidence schema & decision ID is specified. DO NOT declare either as proven profitable. |
| `src/routes/api.charts-research.ts` & V173 proof server | Not present in #805 | Authenticated / feature-gated, owner pseudonym HMAC | Treat as new server surface. Security review and live Node crypto tests, default flags OFF, don't publish secret. |
| `src/components/charts/veto-charts-account.tsx`, scoped V172 account CSS | Account workspace cleanup | Not changed by #806 | Preserve in QA branch; visual Fold/desktop acceptance is still missing. |
| `src/lib/eye-lite-market.server.ts` | Nonblocking volatility, bounded last-good source age | Not changed by #806 | Preserve fail-closed data freshness; do not relabel cached quotes as live. |
| `package.json`, test suites and workflow | #805 adds audit scripts | #806 adds its own V168 workflow | Combine test gates into **one** integration candidate; no bypass of failing Actions. |

## Sequence: do not shortcut
1. Freeze precise HEAD SHAs of both drafts for review. Do not import development through a wildcard file copy.
2. Reconcile their **different base branches** against the same reviewed production baseline, including any features already present in V155.
3. Produce one separate integration candidate branch (not `release/*`) and resolve the chart-experience overlap manually with side-by-side diff.
4. Run `npm run qa:charts-audit-p0` plus V168–V173 test commands, full TS typecheck, SSR build, private account A/B, server crypto, real source identity & staleness, Paper proof, mobile Fold and desktop browser QA.
5. Re-check NEVER LIVE ORDER, NO AUTO-TRADE, no server writes from read-only research. Source-only and client-generated proof must not be represented as exchange-signed or server-persisted.
6. Confirm testability/permissions of GitHub Actions. Observed `startup_failure` runs have zero jobs, so no CI test result is currently available.
7. Obtain explicit UI approval and explicit user command `деплой` before merging into the fixed production service.
8. Confirm `vetointelligence.com`, login redirects, market data, payment-disabled state and rollback SHA after a production deployment.

## Specific P0 risk-review safety correction in #805
The Scanner → Risk Budget read-only receipt formerly keyed only venue + instrument + timeframe + candle time + direction. That can collide when source data is revised or rules change within a candle. The draft now includes precise source timestamps, last close, preceding high/low, relative volume, volatility, side, state and reasons in a **local** evidence key. It is not a cryptographic signature or durable owner ledger. Runtime-invalid direction/state pairs fail closed and return no risk plan / evidence key.
The 10 exact research-plan test callbacks passed when source TypeScript annotations were stripped and functions executed in an isolated JavaScript harness. **This is not Node test, TS check, browser QA or evidence of PnL.**
