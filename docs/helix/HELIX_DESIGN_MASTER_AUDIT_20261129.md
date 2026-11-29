# HELIX Design master — phase 01 baseline and acceptance register
Date: 2026-11-29. Production hold. This is a source audit, not browser acceptance.

## Verified baseline
Render LABS service veto-charts-live (srv-dbqctpl6e07s73eri20g), live deployment dep-dc383be7bikc73cdpb1g, finished 2026-11-25T06:38:16.998522Z. SHA 74726b489bbf5ba8f5c0e91f95bec9fe1eac5553. Release branch release/veto-charts-v134-production-candidate-20261111 compares identical (0 ahead/behind); auto-deploy and PR previews off for this service. No infrastructure changes.
PR #915 merged (legacy premium/evidence); #929 merged (titanium risk and execution UX); #941 open, not merged, but V241 provider and guest presentation gate present in actual baseline; #947 merged (approved dual screen V246). V249 guest showcase and V250 native graphic also present. Do not merge stale branches wholesale.
Historical QA claims in PR bodies are not current QA evidence.

## Screen inventory / status
| Phase | Existing source | Gap / next acceptance |
|---|---|---|
| 2 | route imports command-v240, approved-v246, showcase-v248; legacy premium CSS exists but not route import | audit cascade before consolidation, dark/light and RU/EN visual QA |
| 3 | HelixDiscover, HelixResearchScale/Evidence, HelixGuestShowcase V249, HelixDecisionGraphic V250 | preserve approved artwork; five illustrative scenes vs six-stage target lifecycle; historical 674,802,060 is owner-reported, unreconciled, dated, not live metrics |
| 4 | VetoLiveWorkspace, VetoHelixRuntimePulse, overview member journey and quick links | duplicate onboarding/hero and readiness; live intelligence/performance links alias overview; verify runtime contracts before new status readout |
| 5 | Paper intelligence/ledger, research evidence | no dedicated verified live strategy intelligence surface on this route; Logic contract pending review, no research candidate promoted |
| 6 | VetoHelixRiskMandate (paper), VetoLiveBotControls focusRisk (live) | inventory and UI acceptance of existing limits; no change to authorizations, no invented fields |
| 7 | VetoHelixVenues, VetoHelixExchangeGuide and shared exchange workspace, Hyperliquid account link | link or discovery does not certify execution. Verify actual connector, scope, sync and permission states |
| 8 | VetoLiveWorkspace positionsOnly, VetoManagedFuturesLedger, Paper ledger | distinguish unavailable from confirmed empty, verify fees/funding and source timestamps before claiming net P&L |
| 9 | Paper performance view; Live performance resolves to overview | separate source-specific charts only when confirmed returns/costs/benchmarks exist |
| 10 | VetoHelixCommandCenter (owner-scoped runs, ticks, funding, operator actions and bound risk) | visual compactness, data provenance, worker/eligibility state, no authorization edits |
| 11 | Paper timeline/interventions, live ledger | unified decision ledger UI pending verified compatible contracts; no cross-mode conflation |
| 12 | HelixMembershipProvider, VetoHelixMemberJourney, HelixGuestPresentationGate | five states present; verify auth switch, unavailable, paid/pilot access, nonmember; preserve protective controls, no checkout changes |
| 13 | existing route nav is 7 live / 9 paper sections | mobile five-tab layout not implemented; test 320–1920, Fold, iOS, Android, tablet, RU/EN, themes |
| 14 | separate server authority | production hold; no changes to Logic, live orders, risk, credentials, payments, DB or other branches |

## First scoped implementation
- Route copy differentiates Live workspace selection from actually starting bot, localizes Russian risk navigation and Live label.
- Guest theatre explicitly identifies five illustrative scenes and six-stage target lifecycle; no change to approved art, scene behavior, billing or backend.
- Existing screen paths and authorization components preserved.

## Acceptance gates
1. Audit all imported UI components and versioned Logic contract; isolate shared component changes.
2. Execute npm run test:helix, npm run typecheck, npm run typecheck:charts and actual candidate build on exact SHA. Do not weaken source assertions.
3. Real browser guest/member/unavailable/paper/live-readiness interactions, no state-changing trading actions; inspect screenshots for all critical widths, dark/light, RU/EN. Physical Fold and iPhone acceptance requires real devices.
4. Verify preview exact SHA on existing authorized QA only; do not create services or trigger production deploy. Do not use Chart QA in parallel without coordination.
5. Draft PR only; no release until owner approval and evidence. Integration blockers remain open, not disguised as empty/zero values.

## Phase 02/04/05/09/13 operational shell increment
- Added route-scoped `veto-helix-design-master.css`: compact masthead, 44px mode controls, light operational token and membership overrides, 900px navigation breakpoint and narrow More menu. Existing approved Discover/Paper artwork retained; complete light-mode acceptance still pending.
- Mobile primary navigation Overview / Strategy / Risk / Portfolio / More; remaining destinations are reachable in More, with mode retained and current-page semantics. Desktop keeps full sidebar. More uses native details and resets on mode/view navigation.
- Live Strategy and Performance now resolve to distinct unverified-data sections rather than the same Overview; no fabricated regime, strategy performance or balances. Existing overview and protection controls remain linked; Paper results are separate.
- Repeated onboarding quick links hidden only for verified member when the existing three-step membership onboarding is present.
- Extended registered V240 source tests and existing read-only Playwright acceptance for both nav layouts, mode continuity, live analysis status and screenshots. Added widths 393/414/1280/1920. Tests prepared, not executed.
- Pending: actual full app build, runtime navigation and theme QA, browser screenshots, verified existing QA preview, authenticated owner sessions, Fold/iPhone physical tests; independent Logic contracts for meaningful Strategy and Performance views. Production hold remains.

## Phase 04/06/07 operational hierarchy increment
- Live Overview places existing owner-scoped runtime pulse and controls before market terminal; original Futures ledger, shared exchange management and protective actions remain available.
- Runtime pulse groups recorded HELIX configuration states without conflating ARMED and RUNNING, and displays UTC browser response receipt date/time, explicitly not exchange sync or observation time. Existing read-only requests and account filtering unchanged.
- Exchange Command keeps existing shared hub first and moves the instruction guide into native disclosure. Hyperliquid account route remains an entry, not certified execution.
- Paper Risk displays draft/activation boundary and illustrative capital disclosure before inputs; existing validation, presets, storage and authorization logic unchanged. Separate Live risk link retains independent server controls.
- Scoped light-theme and compact layout rules added for operational pulse, account passport, exchange guide and mandate editor. Existing dark presentation and approved public artwork retained. Visual QA still required.
- New source assertions in registered V240 suite. No full Node test, TypeScript, build or browser execution performed by this increment. Source gaps: true exchange sync timestamps, account-level permission matrix, actual strategy/regime and complete reconciled portfolio/performance contracts remain to verify. No new APIs or fabricated data.

## Phase 08/09/10/11 portfolio and Paper increment
- Live Positions now mounts a HELIX-only read-only portfolio surface above the existing owner-wide Futures execution ledger. It reuses V244 account evidence and existing authenticated GET account list and futures-position endpoints; the endpoint already checks owner and rate limit. Owner/token checked before and after read; account/asset/session changes reset the evidence component. No execution controls added. Binance Futures BTC/ETH/SOL is the existing supported snapshot pathway, not universal venue or Spot support.
- Equity, available balance, total exposure and net P&L remain explicitly unavailable rather than zero. Live performance links to real position and execution evidence, but no full performance curve or costs reconciliation is asserted.
- Paper: selected run identity, recorded state, initial virtual capital and virtual cash balance from already loaded owner-scoped journal; cash is not equity. Performance view discloses journal window (100 events, 20 funding records). Decision rows expose existing action, simulated fill type and full journal hash; no independent execution or profitability claim. Static venue catalog no longer implies that an actual account is disconnected.
- Paper read/auth/parser/worker logic preserved; chart embedding excluded from added detail sections. Responsive scoped CSS and additional source/browser tests prepared. No live exchange snapshot fetched in this session, no actual browser or Node suite executed.
- Remaining: independent Logic regime/eligibility/strategy-version contracts; complete account aggregate, fees and funding reconciliation, complete historical performance, actual worker heartbeat and independent source integrity. Existing shared live-bot controls still contain a RUNNING/ARMED display mapping to review separately without changing execution logic.

## Phase 05/12/14 — strategy release registry and status clarity
- Reviewed Logic PR #965 filenames read-only. Offline research artifacts are not runtime admission contracts; no Logic code or branch merged.
- Live Strategy now exposes the existing account/market-specific GET bot-releases registry, filtered to HELIX. Session owner and token are checked before and after request, malformed results fail closed, scope changes remount results. Expiry is displayed as a time condition, not proof of current authorization. No execution action or new endpoint.
- HELIX-specific BotForm presentation distinguishes registered RUNNING and ARMED, raw stored state and reported execution status. Unknown state no longer displays a draft label in HELIX. Shared non-HELIX status rendering and all order/control conditions remain unchanged.
- Discover Membership explicitly displays the verified/pending/unavailable state and independent trading authorization boundary. Member masthead links to existing membership management instead of duplicate Command Center. No access-check logic, payment or entitlement changes.
- Added scoped responsive styling and source/browser assertions for registry privacy, status copy and membership boundary. No browser, build, Node suite or authenticated release fetch executed.
- Remaining: Logic contracts for regime, hypotheses, challenge and strategy evidence; current signed release/permission data on real accounts; full visual/physical acceptance, light/dark coverage and release candidate build.

## Final acceptance increment — quality and execution blockers
- Baseline 7aba13f49a917df503036e5eb229e9888418d457: six existing source-only suites (V240 13, V249 3, V246 7, V241 5, V27 3, V31 3) executed with an isolated JavaScript test/strict assertion/readFileSync adapter against exact GitHub source texts: 34/34 passed. This is not a native Node full suite, typecheck, or browser run.
- Local environment has Node 22.16.0 and Chromium but no checkout; noninteractive git ls-remote failed with DNS resolution of github.com. PR baseline workflow 46231428224 is completed / startup_failure; no retry, billing change or new paid resource.
- Scoped light-theme repairs for V244 account evidence and Paper risk surfaces, 44px action/input targets, compact narrow layout, More closes on Escape with summary focus restored. Strategy copy now distinguishes available release registry from missing research evidence.
- Browser test expanded to language/appearance matrix: EN/RU, dark/light, 320x740, 393x852, 820x1180, 844x390, 1440x900; checks viewport overflow, risk input height, theme surface, screenshots. Prepared only, not executed.
- Final release remains blocked on native typecheck, full test suite, build, actual browser QA/preview and physical device acceptance. No trading logic, payment, permission or infrastructure change.

## Integrated release acceptance receipt
- Tested integration HEAD: `3c4a762767d66bf8fe011b0d69a4a7a293f4a3f8`; release parent `901de30f59296ce7afe7b0ec80c5ef47326a061e`. Verified 36 commits ahead, 0 behind, 13 Design paths, draft PR #966 mergeable. No release ref update.
- Seven source-only suites executed against exact integrated GitHub file contents via isolated JavaScript test/strict assertion/readFileSync adapter: V240 13/13; V249 3/3; V246 7/7; V241 5/5; V27 3/3; V31 3/3; V245 6/6. Total 40/40.
- Portfolio/strategy read-only boundary: 18/18 isolated behavior checks on the existing `read`, `isAccount`, `isRelease` function bodies from blob `b8572eaab55dfcc6114bbcd918a475161780ff4a`, with only TypeScript annotations removed and mocked session/fetch. Cases: verified GET; owner/token mismatch before and after fetch; session failure; sign-out; server error; invalid/missing payload contract; abort before/during fetch; valid and invalid account/release records. No real accounts, credentials, exchange requests or trade actions.
- CI run 46236735270, pull_request, startup_failure, path BuildFailed, zero jobs and zero artifacts. Actions permissions endpoint unavailable through current connection; billing/permission root cause unconfirmed.
- Local Node 22.16.0, TypeScript 5.8.3 and Chromium 144 available, but no source checkout; noninteractive git ls-remote fails with Could not resolve host: github.com. No npm registry resolution either. No native repository test suite, typecheck, build, visual screenshot or physical acceptance claimed.
- Freeze feature work until an authorized existing build environment is available. Do not merge or deploy based solely on these checks.

## Owner-approved Guest Experience V3
- Guest-only scope, approved following the 2026-11-29 concept review. Existing V249 guest gate, subscription price and billing CTA preserved. Existing membership, live control, route and server API blobs verified unchanged against 43922f582965cf48a33ecd119cfeec0525b1c587.
- Hero positioning: Beyond signals / За пределами сигналов, explicitly research-stage, no confirmed trading edge.
- Six-step coherent hypothetical BTC/USDT decision demonstration: Observe → Research → Challenge → Decide → Protect → Remember. WAIT and no new position are explicit illustrative outcomes; no actual market data, financial figures, or order actions. Original native graphics remain, with distinct Decide/Remember additions and existing Execute visualization in a separate disclosure.
- Adaptive strategy target architecture; six module previews with research/acceptance status; public markets and research links; research transparency categories, published research link, approach comparison and membership scope. Educational previews are schematic, not screenshots or authenticated private data.
- Responsive 6/3-column lifecycle, 3/2-column product grid, compact disclosure controls. Existing cinematic geometry and motion safeguards retained.
- 9/9 source-only assertions across V249 and V241 passed via isolated JavaScript adapter at 5d6a0983f7bd18d0adeb7e73532ed105dcabc197; five protected route/access/API/control files verified byte-identical. Updated real browser script for six stages, WAIT, separate execution and module count; not executed.
- Guest V3 still requires native typecheck, build, RU/EN and dark/light browser/device visual verification. No production deployment or new paid resources.

## Guest Experience V3 — editorial polish
- Added five in-page navigation shortcuts and direct access terms from hero; corrected section numbering to 08 / PRIVATE ACCESS.
- Stable demo content/controls layout with atomic live announcement of stage output only, accessible focus, more visible selected stage, compact mobile navigation, single-column tools at <=360px.
- Clarified market regimes vs volatility as distinct characteristics in the illustrative architecture; connected visual branches and reduced repeated research navigation.
- Guest-only light editorial canvas and surfaces with explicit dark cinematic hero, theatre, layer art and membership. Existing motion/reduced-motion contracts retained; visual contrast not yet browser-verified.
- Extended guest browser script for navigation targets, module disclosure, six-stage lifecycle, and 20 RU/EN × light/dark × portrait/landscape viewport cases. Prepared only, not executed.
- 10/10 source-only tests across V249 and V241 passed with isolated JS adapter at 58ba49863d8f25b10eccb1d6f9aa194718bbb8d1. No change to member access, trading logic or billing. Build/physical QA remains pending.
