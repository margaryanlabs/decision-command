# VETO Decision Command — Institutional UX & IA Audit
**Date:** 2026-11-01  
**Baseline:** `main` @ `d030c1d9c267e30d428dbf05b2862545aac36dc0` (last observed head; recheck before merge)  
**Scope:** code-level information-architecture, navigation, localization, style layering, account/workspaces and integration plan. No browser/production QA claimed.

## Verified facts (source files)
1. `src/components/shell/nav.ts` defines 6 private PRIMARY items and 28 SECONDARY+ADVANCED tool destinations, plus separate PUBLIC/FOOTER navigation. These are not all distinct user roles or all independent workflows.
2. `src/components/shell/app-shell.tsx` contains a manually-maintained `TOOL_GROUPS` classification and a separate route-path-to-mode switch. `src/components/shell/command-palette.tsx` independently constructs navigation search groupings. `src/components/account/my-veto-nav.tsx` maintains a fourth independent set for personal workspace tabs. **Risk:** contradictory locations, omission after adding a new route.
3. `src/routes/__root.tsx` links 14 global CSS stylesheets (including successive polishing, red theme, institutional, research, design system, light appearance, and responsive safety), in addition to component CSS. This is a maintainability and specificity audit target; specific cascade collisions require visual review.
4. `src/lib/i18n.tsx` offers 14 locale options; string lookup falls back to English. Many pages branch with `locale === 'ru'`, so other selections can display English text and mixed-language surfaces. **Do not claim full 14-language coverage.**
5. `src/routes/_shell.app.tsx` layers a decision-specific in-page section navigator over global navigation. Dashboard imports multiple cockpit/experience sections; content priority needs browser verification, not speculative deletion.
6. `src/routes/_shell.profile.tsx`, `_shell.account.tsx`, `_shell.settings.tsx`, `_shell.connections.tsx`, `_shell.portfolio.tsx` overlap in user's mental model of `My VETO`. Keep account identity/security separated from exchange permissions and portfolio data.
7. `src/routes/alpha-factory.tsx`, `research-ops.tsx`, `research-discovery.tsx`, `research-prospective.tsx`, `frontier.tsx` represent distinct experiments, but need a single research hub with contextual project navigation.
8. Public `/eye` intentionally allows source-backed world evidence without auth; private `/gods-eye` and other guarded destinations must stay protected. Data absence is not evidence of a running engine.

## Quantified scope from the main branch tree
- 1,823 file blobs across 1,908 tree entries (files and directories).
- 99 `src/routes` TS/TSX files, 90 of which are TSX pages/layouts; not all are independent customer-facing destinations.
- 88 source CSS files under `src`, totaling 1,150,439 source bytes (about 1.1 MiB **before** minification and bundling; this is **not** the production CSS payload).
- `src/components/shell/app-shell.tsx` is 672 lines long and mixes navigation, group metadata, state and viewport handling.
- The current `DICT` in `src/lib/i18n.tsx` has 92 EN and 92 RU values, versus **8 out of 92** for each of the 12 other selectable locales (based on dictionary literal entries). Route-level conditional strings are not included and may lower real coverage.
- Prioritize locale completeness and honest partial-language disclosure before claiming global coverage; `ar` RTL must be separately regression-tested.

## Open work, not part of main
- #689 `feat/veto-command-telegram-mini-v1`: `/command-mini`, `/command-web`; in DRAFT, overlaps research and globe/AI UI.
- #690 `feat/veto-autocharts-workspace-20261027`: `/charts`, adds nav and i18n entries; in DRAFT. **Do not add `/charts` link to main until route is merged or staged together.**
- #691 offline prospective evidence ledger; DRAFT, no requirement for live data / deployment.
- #688 selfhost recovery staging; DRAFT. Do not depend on restored Railway/Supabase.
No merge or live execution action is authorized by this document.

## Target IA (product-level, not an immediate breaking route rewrite)
- **COMMAND:** `/app` — one current-context decision, risk verdict, freshness, evidence; link out to specialist desks.
- **MARKETS:** `/markets`, `/asset/$symbol`, `/terminal/$symbol`, then `/charts` after #690 integration. Asset/workbench navigation stays contextual.
- **INTELLIGENCE:** public `/eye`, private `/gods-eye`, `/fio`, `/ai`, `/network` and sourced event timelines. Link observation → evidence → hypothesis → market reaction without causal overclaim.
- **CAPITAL & RISK:** `/portfolio`, `/risk`, `/flow`, `/bots`, `/paper-trading`, `/alerts`, `/automations`. Paper vs live and read-only vs authorized must never blur.
- **RESEARCH:** `/research-ops` as index into Alpha Factory, Discovery, Prospective, Frontier, validation, experiments, models, outcomes. Specialist routes are contextual tabs, not top-level clutter.
- **MY VETO:** `/profile` (overview), `/account` (exchange connections/permissions), `/connections` (sources), `/settings` (security and policy), plus personal preferences. `/portfolio` may be linked here but remains a capital workspace.
- **OPERATOR/ENTERPRISE:** preserve entitlement-gated URLs; omit from ordinary navigation unless the user has the capability. Never move access control to display-only checks.
- **PUBLIC:** guest data sources, `/eye`, public intelligence and source status, with accurate OFFLINE/STALE/NOT_MEASURED states.

## Visual system
- Canonical dark theme: near-black surfaces, VETO vermilion accent, neutral separators, muted density; reserve green/amber/red for quantified states, not decoration. Light mode must remain accessible.
- Shell hierarchy: compact global topbar (asset, source freshness, search, account), narrow collapsible left rail (5-ish destinations), content-specific tabs, optional right evidence inspector. A mobile bottom bar must preserve direct entry to critical workspaces, not hide safety/portfolio in accidental menus.
- Standard units: typography scale, spacing/density, border radii, table row heights, graph tooltips, data status and empty states. Use design tokens, gradually remove conflicting global rules only with regression coverage.
- Bloomberg lesson: fast keyboard navigation and information density. Palantir lesson: clickable source chain and explicit provenance. VETO differentiator: auditable abstention/risk gate and outcome learning.

## Prioritized execution
### Phase 0 — safe in code, no infrastructure
1. Inventory + record IA and cross-PR conflict map (this document).
2. Improve labels and contextual group organization while preserving all 28 tool routes and private guards (same draft PR).
3. Establish minimal unit regression for all route destinations to appear exactly once in tool groups and keyboard search. No production merge until validated.
### Phase 1 — shell/navigation
4. Consolidate route metadata into one typed registry used by sidebar, command palette, breadcrumbs, right inspector and mobile. Account and operator access is still enforced server-side.
5. Add explicit workspace states: Public / Private, Source LIVE / STALE / OFFLINE, Read-only / Paper / Live Locked.
6. Create responsive IA at 360, 390, 768, 1024, 1440+ widths; preserve visual fallback if WebGL is unavailable.
### Phase 2 — workspaces
7. Simplify /app into a prioritized decision cockpit with collapsible details and evidence inspector.
8. Integrate AutoCharts only after #690 passes tests; avoid duplicate chart engines from #689.
9. Group research routes under a hub without removing existing deep links, then align My VETO account/security navigation.
### Phase 3 — languages and visual debt
10. Audit dictionary coverage per locale and per public/private page. Prioritize full EN/RU; label partial locales honestly and finish accessibility/RTL before claiming support.
11. Introduce design tokens + one clearly ordered stylesheet architecture. Consolidate CSS in small reversible changes, verify dark/light and reduced motion.
### Phase 4 — offline QA and release gates
12. Typecheck, lint, unit tests, CI check, local no-backend mode, keyboard UX, screenshots/browser comparisons, source-freshness and fail-closed checks.
13. Before integrating drafts: review #689/#690 overlap, rebase safely without rewriting published history, run required tests, then stage. Keep Supabase/Railway/ClickHouse and trading execution untouched.

### Phase 1 progress in draft #692 (2026-11-01)
- Added `src/domain/veto-workspace-taxonomy.ts` with five centrally defined tool groups and a pure `resolveWorkspaceMode` function. This powers the sidebar and Command Palette and fixes certain previously unclassified workspaces (Paper Trading, Research Terminal).
- Changed sidebar to collapsed-by-desk secondary navigation (one group expanded at a time), auto-revealing deep-link groups and using `useId` to avoid desktop/mobile duplicate element IDs.
- Command Palette now searches core destinations, 28 grouped specialist destinations, account settings and assets without claiming `/charts` before #690 lands.
- Improved RU labels for Paper Trading, alerts and Edge Lab; clearly marked the twelve non-EN/RU locale choices as previews because most dictionary entries fall back to English.
- Added source-based `tests/veto-navigation-taxonomy.test.mjs` to the existing `test:design-system` step of `prebuild`.
- Connector-side source review confirms all 28 grouped tool routes are unique and preserved. **Not yet verified by local Node, typecheck, browser or CI**; do not merge until those gates pass.

**CI status (2026-11-01):** latest GitHub Actions run for this PR head reports `startup_failure` with **zero jobs** (run `41301729628`). This is not a test failure from the updated files; its exact underlying platform cause is not established. Full Node suite, TypeScript checking, Vite build, browser QA and screenshots remain unverified. Do not merge/deploy on that basis.

## Phase 2 progress — Command Center 2.0 (2026-11-01)
- **Truth reconciliation:** global decision strip previously used a separate timestamp/boolean check and did not require `evidencePhase === "LIVE"`; it now calls the same `isCurrentDecision(snapshot, now)` as the main Decision Workspace. This is a safety/consistency fix, not a new trading capability.
- **One primary verdict:** global decision strip is hidden only on `/app`, where a separate selected-asset hero already owns the decision; the strip remains available on other eligible private desks.
- **Institutional first-fold hierarchy:** /app introduction shortened to a compact task header; action correctly describes the private evidence room rather than implying it is an explanation of a guaranteed verdict. The rest of the original hero, gates, asset selector and quicklinks remain.
- **Source passport:** `src/components/command/decision-evidence-passport.tsx` renders a read-only disclosure under the original decision stage with source identity, observed UTC, evidence ID and model version; it uses the same selected snapshot, no new data queries. Its pure `src/domain/decision-evidence-passport.ts` projection distinguishes `CURRENT`, `HISTORICAL` and `UNAVAILABLE` based on the existing current-decision gate and actual observation metadata; no records are fabricated.
- **Legacy detailed cockpit fix:** expired/stale verdicts and their risk/confidence/evidence scores no longer appear as current, including the AI Brief query. An independently fresh quote remains distinct from a current decision.
- **Responsive/accessibility:** route-scoped disclosure styling includes small viewports, keyboard focus, light appearance and reduced-motion constraints.
- **Tests:** new `tests/veto-command-evidence-passport.test.mjs` is wired into `test:decision-experience` (prebuild); the existing legacy global-strip contract was strengthened to require `isCurrentDecision`. 12 connector-side static assertions passed for code wiring and route preservation. **Node/TS/browser/CI execution not confirmed**.
- **Remaining:** visual QA in real browser and devices, trace through actual stale/missing source states, verify bundling/typechecks and conflicting PRs #689/#690 before integrating. Do not deploy or merge until these are done.

## Phase 3 progress — mobile command readability and evidence traceability (2026-11-01)
- New route-scoped `command-workspace-mobile.css` is imported **after** the prior Command themes. The three original Markets / Portfolio / Research links form a touch-scrollable horizontal row under 700px, preserving the original destinations and not pushing three full-width tiles down the screen.
- Existing `veto-command-waypoints` anchors to Market / Source verification / Personal context become scrollable keyboard-linked navigation on narrow screens. Target sections receive an offset for the shell header; no new routes.
- The metrics rail in `DecisionProofPanel` now has a focusable named region for keyboard scrolling; the market data and gate logic are unchanged.
- Evidence Passport now offers a *user-triggered, read-only* **Copy Evidence ID** button when a real ID is present. Clipboard success/failure is handled explicitly, including unavailable browser permissions. The control never saves, sends, generates or mutates evidence IDs.
- The Passport itself owns its responsive 2-column summary under 480px and 1-column fallback under 340px; no duplicate responsive source rules in the mobile stylesheet. Copy feedback has an accessible live region and focus indication.
- Added two source regression tests in `tests/veto-command-evidence-passport.test.mjs` for actual ID copying, missing-ID handling, keyboard a11y, mobile navigation route preservation, anchor existence, and dark/light/reduced-motion declarations. The test is already linked to `test:decision-experience`.
- **Verification limit:** connector-side source checks only. No verified browser or real-device screenshots, Node test execution, TypeScript build, WebGL behavior or data-source reinstatement. All production resources remain untouched.

## Phase 3 progress — dense review lenses and mobile (2026-11-01)
- Preserved the real first-fold DecisionHero, DecisionProofPanel, selected-asset market OHLC chart, and fail-closed Evidence Passport.
- Converted secondary `/app` model/feed inspection and personal-risk context into **accessible disclosure lenses** with one open at a time. Both are closed initially, their hook/data-heavy descendants mount only when requested, and in-page links or direct `#veto-command-evidence` / `#veto-command-personal` URLs open the correct panel.
- Existing optional Evidence Atlas and full Evidence Vault now also defer mounting until their native `<details>` disclosures open; saved evidence was not modified.
- Added route-scoped `command-review-lenses.css`: calmer source/risk hierarchy, touch-sized triggers, compact mobile horizontal waypoint scrolling, focus visibility, explicit light appearance, and reduced motion. No new made-up graph data or signal colors.
- Extended unit/contract tests `tests/veto-command-review-lenses.test.mjs` into the standard `test:decision-experience` prebuild gate; validates lazy source/risk/Atlas/Vault mounting, deep links, accessibility, CSS scope, and preservation of existing decision protection.
- Strengthened `projectDecisionPassport` so no `CURRENT` status is projected without a valid observed UTC timestamp, including a regression case.
- GitHub branch review verified the Evidence ID copy action already exists with explicit success/failure states; this phase leaves that existing implementation unchanged.
- Connector-side verification checked twelve positive source/interaction contracts, **not** a Node/browser execution. The Actions `startup_failure` blocker still requires resolution before merge.

## Phase 4 progress — CI blocker triage and chart inspection (2026-11-01)
- **Platform CI evidence:** GitHub Actions runs on `main` have reported `startup_failure` since before this PR (e.g. runs `41119295818`, `41297924921`). The latest PR run `41303893167` reports zero jobs, no usable job logs, workflow label `BuildFailed`. This matches already-existing open platform issue **#507**, created 2026-10-10. The root cause is NOT established. Do not try to "fix" it by swapping pinned workflow actions or touching production.
- **Owner-only next step for CI:** inspect repository/organization GitHub Settings → Actions → General, billing/spending limits, and runner provisioning, then consult GitHub Support with issue #507 and run IDs. Only actual allocated jobs and passing checks will clear this gate.
- **Offline test entrypoint:** `npm run test:command-offline` runs four source/pure-domain tests via Node's built-in test runner with `--experimental-strip-types`. It is designed to need neither market-data infrastructure nor `npm ci` (Node 22 with TS strip support). Included the same chart test in the standard `test:decision-experience` suite. **No executable checkout was available here**; this is a new reproducible command, not a claim that tests ran.
- **Chart correctness:** selected-candle cursor color now reflects that candle's observed OHLC (close versus open), instead of the entire viewed window's net return. Original observed-only candles, volume, UTC and keyboard navigation stay unchanged.
- **Passport consistency:** status text, marker and disclaimer now agree on the validated passport projection. A caller's `current` flag cannot produce a CURRENT label when observed time is invalid.
- **Deep-link reliability:** clicking the passport's source link now directly reveals the source lens even if the hash is unchanged. Existing hash navigation and source verification route are kept.
- **Static source verification:** eight targeted source contracts passed for the above changes, but cannot substitute for Node, TypeScript, CI, actual rendering or touch QA.

## Phase 5 progress — per-asset multimodel truth and historical chart clarity (2026-11-01)
- **Cross-asset bug:** `useMultimodelLive(symbol)` retains prior React hook state while selecting a different symbol. Previously its `rows` and `consensusRows` were not filtered to the requested `instrumentId` at presentation time, so prior-asset estimates could momentarily appear in the new asset's source desk. Added `src/domain/multimodel-observation-boundary.ts` and matching filters for both model provider rows and consensus. No server-side model or decision authority changed.
- **Freshness contract:** model and consensus rows now require LIVE read-model transport, finite positive time, provider cadence, and no timestamp beyond 5 seconds in the future; a degraded transport takes precedence over previously cached fresh provider rows.
- **Command source desk:** VETO Core, KRONOS and FinGPT directions show only when their individual provider status is LIVE; otherwise they display an explicit unverified state rather than a cached direction. Consensus shows NO CURRENT CONSENSUS unless the actual consensus is LIVE. Header now says SOURCE STATUS, not an unconditional LIVE EVIDENCE claim.
- **Data-health identity:** features/regime/context status rows use canonical symbol matching (`BTC` ↔ `BTC-USDT:perpetual`) and become unavailable when data-health transport is not LIVE. No cross-symbol fallback.
- **Chart accuracy:** UTC last-closed-candle time now includes age in minutes, distinct from the engine's LIVE decision; chart cursor index accounts for viewBox's internal [13, 807] plot boundaries instead of interpolating across the entire 820-unit canvas. Exact 32-minute source-freshness threshold remains unchanged.
- **Regression gates:** added `tests/veto-multimodel-boundary.test.mjs` to `test:command-offline` and `test:decision-experience`, and enhanced `tests/veto-command-chart-review.test.mjs` for chart cursor/age correctness. Source-level inspection confirmed **17/17 wiring assertions**. **Not yet tested with Node, TypeScript or a browser** due to inaccessible remote checkout/zero-job GitHub Actions.
- **Release blocker:** do not merge/deploy without healthy GitHub Actions, typecheck and actual real-device source-outage and asset-switch testing. Follow pre-existing #507 for owner-level Actions runner investigation.

## Phase 6 progress — clock expiry, scoped network status, bounded polling and executed domain tests (2026-11-01)
- **Clock-driven expiry:** `useMultimodelLive` and `useMultimodelConsensusUniverse` now subscribe to the shared `useEvidenceClock`, so provider/consensus freshness is re-evaluated every second even when no new rows arrive. The previous `Date.now()` inside `useMemo` only recalculated on row/transport changes.
- **Rapid-symbol-switch safety:** a per-asset transport identity prevents a previous BTC/ETH request from describing a newly selected asset as reachable while its current read remains pending. Model rows and consensus remain strictly filtered by canonical `instrumentId`.
- **Order-independent consensus:** `latestConsensusBySymbol` chooses the newest valid observation per asset, preferring current evidence; invalid/future timestamps cannot override an observed row. The former `Object.fromEntries` over server-descending rows could select the oldest duplicate.
- **Read-model pressure:** per-asset and universe polls now use 5 seconds after nonempty success, 30 seconds after empty success, and 60 seconds following failure instead of a permanent 5-second retry loop. Source authority and existing public read endpoint contracts remain unchanged.
- **Malformed provider guard:** invalid provider values cannot trigger `.toUpperCase()` in the Command source desk.
- **Repository tests:** added `tests/veto-multimodel-pure.test.mjs` (8 pure tests) to `test:command-offline` and `test:decision-experience`; expanded source contracts for transport/symbol identity, clock re-evaluation and pressure backoff.
- **Actually executed (local isolated subset):** Node v22.16.0 `--experimental-strip-types` passed the 8 tests from the exact GitHub `veto-multimodel-pure.test.mjs` (8/8), plus two original pure tests from `veto-multimodel-boundary.test.mjs` (2/2). The exact tested production module bytes were verified against GitHub blob SHA: `src/domain/instrument-identity.ts` `b260f5f…`, `src/domain/multimodel-observation-boundary.ts` `65fc833…`; committed pure test `5ae0869…`. These are **domain-only tests**, not the complete repository suite.
- **Not verified:** frontend typecheck/build, React lifecycle integration, real browser chart/touch behavior, authenticated data flows, and successful hosted CI. Existing issue #507 still blocks zero-job Actions runs. Remain DRAFT, no merge/deploy.

## Phase 7 — VETO 3.0 Unified Noir / six connected spaces (2026-11-02)
**Source of visual direction:** existing VETO Academy (`#050607` canvas, `#f3f3f1` ink, `#ff553d` coral) and recorded mobile review. Scope is a design/navigation refactor, not a rewrite of data engines, auth or execution.

- **Six product destinations:** VETO NOW `/app`; Markets `/markets`; VETO Eye `/eye`; Research `/research-terminal`; Academy `/academy`; My VETO `/portfolio`. Existing public navigation exposes the same conceptual spaces; its guest NOW surface is `/live` rather than the protected `/app`.
- **Specialists preserved:** Agent `/bots`, paper trading `/paper-trading`, risk, journal, model governance and all deep links remain in the existing specialist taxonomy and command palette. No route deletions or access changes. Academy and Eye stay public. Portfolio and private Command continue to require auth.
- **Responsive wayfinding:** mobile keeps four readable primary shortcuts plus a genuine full-workspace drawer, not six 9px icons; guest mobile now has four public shortcuts. VETO NOW uses one in-page asset scope instead of a duplicate mobile header selector.
- **Shared token layer:** new `src/components/shell/veto-unified-noir.css` skins the authenticated shell and decision desk; `src/components/public/veto-public-unified-noir.css` aligns public navigation, Eye and Research with Academy. Both preserve light mode, keyboard focus, reduced-motion behavior and meaningful live/stale/risk colors.
- **Decision-first Command:** replaced redundant oversized page masthead with concise VETO NOW identity, retained the actual `DecisionWorkspace`, `CommandMarketTrace`, evidence passport, verified source/risk lenses, restricted trading links and deep expert desks.
- **Verification:** six new `tests/veto-unified-noir.test.mjs` contracts are included in `test:command-offline` and `test:decision-experience`; existing navigation and responsive design contracts updated for the new truthful topology. GitHub connector static readback confirmed **12/12** structural checks. This is NOT a completed browser/Node/TypeScript run for this phase.
- **Preview attempts and explicit blocker:** independent Vercel project on the secondary free team accepted prior full-site builds, but the newest preview deployment request was rejected with `402 payment_required` / `api-deployments-free-per-day` (over 100 API deployments, 24h limitation). Primary Pro team separately reported `402 resource_creation_blocked` due to overdue balance. Render cannot read this private repository. Isolated `preview/veto-unified-noir-20261102` branch contains typecheck and offline-test preview build settings; it is NOT deployed or part of PR #692. Do not advertise earlier preview links as this version.

### Phase 7B — navigation and first-fold hardening
- Fixed a **real CSS specificity conflict**: older `public-nav-v2.css` used `!important` gradient overrides, so new dark palette initially did not consistently apply. Scoped Academy-black override to non-light mode with sufficient priority and matched TanStack's actual `data-status="active"` on public links.
- Added `primaryVetoDestination(pathname)` for deep-link active-state mapping (private `/gods-eye` → Eye, `/alpha-factory` → Research, `/asset/BTC` → Markets, paper trading/agents/risk → My VETO), with unknown system/operator paths remaining unselected. No route redirects, no auth bypass.
- Fixed viewport-clipped mobile drawer: `100dvh` height, flex column and independently scrolling specialist navigation; reserved right padding for the Radix close control.
- Reduced VETO NOW's first fold on ≤600px screens: Eye is an accessible icon shortcut instead of a full-width CTA; full ARIA label remains. Localized bottom-tab captions fit narrow RU/EN devices while preserving descriptive screen-reader labels.
- Desktop topbar now identifies the selected main VETO space, while specialist pages retain original runtime/account labels.
- Expanded `tests/veto-unified-noir.test.mjs` to 7 regression cases (deep links, guest authorization, drawer reachability, role/contrast, quick labels and authentic data components). Updated two legacy nav/design contracts.
- **Validation scope:** Source-readback invariants passed 20/20 on the revised source at the time of inspection; checks are structural, **not executed TypeScript, browser, or Node test suite**. Preview is still not deployed because the linked Vercel team reached its `api-deployments-free-per-day` limit. Keep release gated.

### Phase 7C — actual recorded mobile menu issues (2026-11-02)
- Reviewed existing mobile recording of old VETO; its public More menu could obscure the entire viewport. It now has desktop/mobile refs, closes on route navigation, Escape, outside pointerdown and menu-link selection, with cleaned-up event listeners.
- Public navigation switches from six desktop links to the compact mobile row below 1440px, protecting the RU desktop header from narrow-width overlap.
- Authenticated mobile quick actions derive directly from the six-space registry: NOW, Markets, Eye, My VETO (formerly Research was fourth). Research/Academy remain reachable in the full drawer, rather than hiding personal portfolio access.
- Parent-active state for nested asset, model and risk pages is now `data-space-active`; `aria-current="page"` is reserved for actual page routes to avoid misleading accessibility announcements. Both dark and light styles are supported.
- Expanded `tests/veto-unified-noir.test.mjs` to 8 contract tests; revised older responsive assertions. Latest GitHub source readback confirmed 19/19 targeted invariants (not executed Node/browser tests).
- Nothing deployed to production. These changes do not modify execution authority, trading models, data access, or authentication.

- **Release gate:** PR #692 stays draft until actual full prebuild tests, browser validation (390px/768px/1440px), guest vs signed-in navigation, and source-outage states pass. No production merge, migrations, live model/runtime or trading engine changes.

## Phase 8 — Six-space surfaces, accessible research and valid deep links (2026-11-02)
- A new scoped stylesheet `src/components/shared/veto-unified-workspace-surfaces.css` is loaded by Markets (`/_shell/markets`), My VETO Portfolio, public Research Terminal and VETO Eye. Backgrounds, non-semantic borders, type hierarchy and focus styles converge on Academy's `#050607`, `#f3f3f1`, `#ff553d`. Live/stale/risk states, charts, market facts and trade gates are not replaced or hidden.
- Research Terminal's 6 tabs now implement roving tabindex with focusable ArrowUp/Down/Left/Right and Home/End. `src/domain/research-tab-navigation.ts` is a standalone pure keyboard helper; the same six identities back `ResearchTerminalWorkspace` and direct `?view=` links still work. Tab state does not execute trades.
- **Executed domain tests:** `tests/veto-research-tab-navigation.test.mjs`, exact same Git blob SHA as GitHub `27da5971f0215048ded572bf8426783d16549a05`, ran under Node v22.16.0: **6/6 passed**. Domain module blob SHA `1a81fa45d903ff4d333b95ccbfe1a19a0404aa9d` verified against local copied bytes; `tsc --noEmit --strict --noUncheckedIndexedAccess` passed the domain module after repairing undefined-safe tuple indexing. This does not constitute a full React/TypeScript/frontend build.
- Fixed VETO NOW deep links: `#veto-decision-support`, `#veto-decision-journey`, `#veto-decision-system` open the appropriate lazy advanced `details`, mount children, and scroll with sticky-topbar clearance. Outside hash destinations are not altered.
- Added two design/Research contract tests to `tests/veto-unified-noir.test.mjs` and a deep-link regression (11 tests declared); pure research tabs included in both `test:command-offline` and `test:design-system`. The source-level readback confirmed 15/15 targeted structural invariants at the time of inspection, not the full executable integration suite.
- No production, schema, worker, authentication, paid account or market-execution modifications. PR remains draft until full build/browser QA. Previous Vercel quota blocker means no new VETO 3.0 live link has been verified.

## Acceptance conditions
- Zero missing/duplicate tool destinations; direct links and existing role guards preserved.
- No fictitious live data, no forced redirects to paused backend, no implied trading permission.
- Primary task discoverable in <=2 navigation actions (to be measured during UX QA).
- RU and EN labels consistent in the revised shell; untranslated locales not presented as finished.
- 320–390px navigation, keyboard, RTL and no-WebGL fallback verified before launch.
- All production, historical data, service credentials, live orders and deployment untouched until separately approved.
