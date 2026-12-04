# HELIX Private V245 — Integrated QA & Release Gate
Date: 2026-11-23
Status: **DRAFT / NOT DEPLOYED / NOT RELEASE-APPROVED**
Branch: `fix/helix-v245-integrated-qa-20261123`
Base: V244 PR #944 head `6c59e7a6b112048eee162ff5018858a87dbf320c`
Original release branch: `release/veto-charts-v134-production-candidate-20261111` at `46badf2b506b364bb4a712359166ec5b925ead1a`
Stack: #940 (V240) → #941 (V241) → #942 (V242) → #943 (V243) → #944 (V244) → V245 integrated QA.

## Why V245 is required
The earlier V240/V241 stage tests were written for their original snapshots. Later changes legitimately moved the HELIX billing CTA to `veto-helix-member-journey-v241.tsx` and replaced the Live Risk page's unqualified control call with `<VetoLiveBotControls ... focusRisk/>`. The old test contracts still matched the superseded source, so they could fail without any product regression. V245 updates these checks to require the actual current UI relationships and owner-bound safety boundaries, rather than deleting protection tests.

## Code changes
1. Update V240 and V241 tests to inspect the correct product/membership component and current Live Risk link.
2. Fix V242 browser timer annotation to `number|undefined`, consistent with `window.setTimeout` and `window.clearTimeout` in the DOM TypeScript typings.
3. Fix V243 controlled details UX: the premium Live Risk editor retains the user's expanded/collapsed state while changing risk fields. Real Start/Pause/Stop/Emergency controls remain outside it.
4. Fix V244 evidence component remount key on `owner/accountId/venue/accountStatus/market/instrument`, so reconnecting or revoking the selected account cannot reveal an earlier provider snapshot as if current.
5. Update V243/V244 regression assertions and add `tests/veto-helix-integrated-release-v245.test.mjs` to canonical `npm run test:helix`. The suite now includes 41 individual test-file entries (not a count of passing tests).

## Evidence acquired in the current inspection
- GitHub PRs #940–#944 were all Draft, mergeable, and stacked in the specified order. Last V244 head was 58 commits ahead of the release branch with no behind commits. This is GitHub comparison metadata, not a browser or build result.
- Exact source files and server contracts inspected, including `src/routes/api.charts-live.ts`, `src/lib/veto-charts-live-execution.server.ts`, `src/lib/veto-binance-futures-fills.server.ts`, account-bound risk and the V240–V245 tests.
- 50/50 manual executable connector-side *source invariant checks* passed on V245: routes, access, real order controls, current venue/instrument receipts, optional funding, test suite registration and changed tests. This is **not** a passing `npm run test:helix` execution.
- Container can run Node/tsc, but cannot resolve github.com; repository checkout not available through this local environment. The connected GitHub App supports source inspection/commits but not a full checkout into the test container.
- Previous PR CI: GitHub Actions startup_failure with zero jobs; Vercel check fails on build quota. These are infrastructure failures and do not imply successful compilation or code failure.
- Render LABS connector identified a single workspace label in the Labs account but requires user workspace confirmation before selection/writes. No Render service/preview was mutated.

## Release-blocking checks
- [ ] Run `npm run test:helix` on exact V245 head and capture test summary. Investigate actual failures individually; do not dismiss them as obsolete unless corrected test contracts demonstrate the new behavior.
- [ ] Run `npm run typecheck:charts`, `npm run typecheck`, `npm run build:charts-server-v124` and capture full logs.
- [ ] Browser human/operator QA on HELIX guest, nonmember, member; English default, RU switch; navigation, login/logout/token rotation.
- [ ] Confirm actual market API responses, correct Binance Spot and USD-M, Hyperliquid/HIP-3 classification, stale/429/451 errors and candle receipts.
- [ ] For live owner test data, verify Binance Futures account identity before reading position/funding; do not place or cancel actual orders in QA without separately approved explicit user action.
- [ ] Confirm owner-wide Futures ledger is never presented as selected-account history; funding is symbol/account-wide, not per-strategy realized PnL; no financial performance claim without exact reconciliation.
- [ ] Verify no runaway market polling, controller aborts on symbol/venue/account changes, and responsive layout at 320/360/375/390/430/600/700/820/1024/1440 including Galaxy Z Fold 5 portrait, landscape, folded/unfolded.
- [ ] Check current latest release and concurrent Global/Exchange PRs again at integration time; avoid overwriting parallel work.
- [ ] With confirmed Render LABS workspace, deploy only an isolated QA service pointed at the exact V245 SHA. Do not change production auto-deploy, domain, Supabase, secrets or actual live execution feature flags.
- [ ] Production release requires a distinct owner approval after all gates pass, explicit rollback plan and matching final SHA.

## Non-goals / limitations
- No production changes. No live order action. No billing changes.
- Browser QA, actual test execution, true end-to-end live fills, external exchange permissions and representative production volume have NOT been verified.
- This PR does not add new Bybit/OKX account snapshots or magically enable all assets in the orderable bot.
- No automatic merge of stacked PRs until full integration gate is green.

## Traceability and stop conditions
| Requirement | Source stage | V245 integration condition | State |
| --- | --- | --- | --- |
| Premium HELIX UX while preserving cockpit | #940 | Command Center + Discover routes | Source checked |
| Verified owner membership, billing CTA | #941 | Server GET access + correct component CTA | Source checked |
| Public market OHLCV and accurate source identity | #942 | Venue-bound market catalog and freshness | Source checked; live feed pending |
| Owner-bound Risk / Exchange and safety actions | #943 | Current risk limit, account identity, emergency controls | Source checked |
| Real account position/funding evidence | #944 | Validated account/venue/instrument and nullable endpoint states | Source checked; live API pending |
| End-to-end release | V245 | Node, TypeScript, SSR, Render QA, device, owner approval | **BLOCKED** |

The product must not be presented as production-ready until every outstanding item is independently verified.
