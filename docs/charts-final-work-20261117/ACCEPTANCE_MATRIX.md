# VETO Charts — acceptance and continuation ledger (17 Nov 2026)

**Authoritative contract:** owner's Library file `VETO_CHARTS_FINAL_WORK_BRIEF_2026-11-16.md`, sections A–H and original production video `1000069130.mp4` (98.26 s). Full Work session video frames were not available in this connector runtime: do not invent screenshots, visual acceptance, or exact rendered behavior.

**Repo:** margaryanlabs/decision-command  
**Draft PR:** https://github.com/margaryanlabs/decision-command/pull/847  
**Working branch:** `fix/veto-charts-final-work-20261117`  
**Base:** `release/veto-charts-v134-production-candidate-20261111` at `8814d80543ef4700df2cfb4bf09b7aec2cc38141`  
**Latest reviewed pre-ledger SHA:** `6bf55762e57cb22c4b00c162625552c6672c2cbf`  
**Production evidence:** at video time Nov 16, Render LABS service `srv-dbqctpl6e07s73eri20g`, deploy `dep-dbthenp5efls73cn32lg`, source `8814d805`. This is historical evidence, **not** current Render verification.
**Brand lock:** #0A0A0C / #F5F5F6 / #681A2B, market-only green/red. Distinct Charts and Intelligence Auth/DB.

## Status vocabulary

- `SOURCE_CHANGED / QA_BLOCKED`: committed targeted repair, but no exact-SHA Node/typecheck/build/browser proof. **Not PASS.**
- `PARTIAL / QA_BLOCKED`: some related repairs committed, important acceptance criteria still missing.
- `OPEN`: not yet implemented or proven on this working branch.
- `OWNER_GATE`: explicit owner visual/commercial permission required.
- `NO-GO`: any P0 open, failed or QA-blocked precludes production.

## Required audit-to-code traceability

| Contract ID | Priority | Source-backed status | Commit/files / essential next acceptance |
|---|---|---|---|
| NAV-01 | P0 | PARTIAL / QA_BLOCKED | Account deep-link and mobile nav: `veto-charts-account.tsx` and `veto-charts-v172-account-workspace.css`; verify Fold page-global double dock/header all routes |
| PAPER-OVERFLOW-01 | P0 | SOURCE_CHANGED / QA_BLOCKED | `veto-auto-paper-live.css`: root embedded overlay switched to normal flow, local run/table scroll, nested min-width; check actual 320,360,375,390,430,600,700,820px scrollWidth and text clipping |
| PAPER-LAYOUT-02 | P0 | PARTIAL / QA_BLOCKED | Scoped paper grid/mobile fixes; screenshot metrics/ledger one column and portrait/landscape Fold; no semantic data loss |
| PAPER-STATE-03 | P0 | PARTIAL / QA_BLOCKED | Server valuation stale state pre-existed, virtual mode made explicit; prove costs and heartbeat, quote timings and no fake balance |
| BOT-01 | P0 | SOURCE_CHANGED / QA_BLOCKED | Existing PR #847 changed HELIX four cards to honest research protocols; verify distinct plan actions/status on phone |
| ACCT-01 | P0 | SOURCE_CHANGED / QA_BLOCKED | `veto-charts-member-command.tsx/.css` replaces V187 marketing hero in the signed-in account; uses actual member plan/email, locally saved markets and direct quick actions; one owner-scoped `VetoChartsPaperPulse` is now visible before optional legacy details. Authenticated mobile screenshots/2-owner browser QA and detailed alerts/Risk Mandate remain open |
| STYLE-01 | P0 | PARTIAL / QA_BLOCKED | Paper embedded account tokens scoped (#0A0A0C/#681A2B/#F5F5F6), V139 purple fallbacks cleaned; billing/account/landing/terminal computed CSS and visual diff still required |
| BILL-UI-01 | P0 | OPEN | Pricing cards repeat/oversize; one clear price matrix plus independent HELIX, no ambiguous checkout |
| BILL-CATALOG-02 | P0 | OWNER_GATE | Founding Pro $29 and Founding HELIX $129 separate proposals, not merged or activated. HELIX Private $149/month independent and server disabled |
| BILL-ENGINE-03 | P0 | SOURCE_CHANGED / QA_BLOCKED | PR #847 exact HELIX renewal SKU guard; check period validity/expiry and per-plan API |
| BILL-ENGINE-04 | P0 | PARTIAL / QA_BLOCKED | One-time payment no recurring label corrected; IPN/refund/RLS/idempotency two-user tests remain blocked; merchant OFF |
| SHEET-01 | P0 | PARTIAL / QA_BLOCKED | Evidence no-selection replaced with source-bound snapshot `veto-charts-context-panel.tsx`; 20 Fold open/close cycles, Escape/Back/focus/keyboard not QA |
| DATA-01 | P0 | OPEN | Investigate provider 402 upstream, Eye Lite partial/stale/recovery, source/retry/UTC without demo fallback |
| CHART-01 | P0 | OPEN | Chart-first condensed HUD, scenario and overlay arbitration visual/gesture acceptance still missing; no execution expansion |
| LOGIN-01 | P0 | PARTIAL / QA_BLOCKED | PR #847 returnTo allowlist; verify actual register→email→OTP→account, no localhost, separate Supabase, two identities |
| EXCHANGE-01 | P0 | OPEN | Server/private credential and isolated RLS, fail-closed real trading, status icons, testnet gating require QA, no real trade enabled |
| MICRO-02 | P0 | PARTIAL / QA_BLOCKED | Account routing helper improved; error/refresh/back matrix across all routes pending |
| ROUTE-01 | P0 | SOURCE_CHANGED / QA_BLOCKED | `src/domain/veto-charts-account-route.ts`, 10 allowed tabs + browser history, persisted allowed run hint; browser refresh/back not verified |
| ROUTE-02 | P0 | SOURCE_CHANGED / QA_BLOCKED | Same route helper and account OTP returnTo; invalid/external redirects remain blocked in source; real email QA needed |
| BILL-SEMANTICS-05 | P0 | SOURCE_CHANGED / QA_BLOCKED | `veto-charts-billing-dashboard.tsx`: pay per period, no automatic card charge; expiry/renewal/refund QA pending |
| BILL-AVAILABILITY-06 | P0 | SOURCE_CHANGED / QA_BLOCKED | `veto-charts-membership.tsx`: per-SKU server plans[] guard; missing/wrong plan must fail closed |
| PAPER-IDENTITY-07 | P0 | PARTIAL / QA_BLOCKED | `veto-auto-paper-live.tsx`: source plot 5m independent, Paper is virtual, venue/spot/perp not verified by existing run fields. Server venue/contract receipt still missing |
| PAPER-PROOF-08 | P0 | PARTIAL / QA_BLOCKED | `veto-auto-paper-live.tsx`: removed text-regex scores /100, shows Not Verified instead; structured signed/versioned receipt NOT YET IMPLEMENTED |
| BOT-CARD-09 | P0 | SOURCE_CHANGED / QA_BLOCKED | `veto-helix-collection.css/.tsx`: mobile grid single column per PR #847; real Fold QA needed |
| PAPER-MODAL-10 | P0 | PARTIAL / QA_BLOCKED | `veto-auto-paper-live.css` Paper drawer/login close controls >=44px; ESC pre-existed. Focus trap, return, Android Back, keyboard and scroll lock unverified |
| ONBOARDING-11 | P0 | OPEN | Two real users/new+existing OTP, failed/expired, Auth owner isolation, membership |
| PLAN-CONTINUITY-12 | P0 | SOURCE_CHANGED / QA_BLOCKED | PR #847 HELIX cannot fall to PRO; cross-route SKU/receipt consistency unverified |
| LIVE-01 | P1 | OPEN | L2 and flow provenance readable details, stale source states, mobile table |
| EYE-01 | P1 | OPEN | Eye Lite explainable event + timestamp + provenance/relevance, recovery, no news-trade equivalence |
| LAND-01 | P1 | OWNER_GATE | Explicit approved storyboard and visual before rewriting landing. No current rewrite authorized |
| MICRO-01 | P1 | PARTIAL / QA_BLOCKED | Paper dialog close targets 44px; whole app typography, CTA size, WCAG focus/contrast still needs screen QA |
| COPY-13 | P1 | OPEN | Translate technical jargon in main Paper/Bot UI; retain details in diagnosic section |
| CHART-TIME-14 | P1 | OPEN | ACTIVE structural object must show reassessment time and validity, not historical age alone |
| PRICING-CTA-15 | P1 | PARTIAL / QA_BLOCKED | Per-SKU guard exists; pricing CTA copy across marketing/account/checkout still needs visual+server QA |
| UI-COMPONENT-16 | P1 | PARTIAL / QA_BLOCKED | Source-specific CSS overrides added only for Paper/Evidence; consolidate global mauve CSS layers after approved visual reference |
| RAW-INTERNALS-17 | P1 | OPEN | Move VP-01/V75/ENGINE BUILD and internal jargon to optional diagnostics |
| QA-SCREEN-18 | P0 release gate | OPEN | No authenticated two-user recordings, original video does NOT show signed-in behavior |
| COMMUNITY-01 | P2 | OPEN | Demo vs real posts, security review, responsive layout |
| ACADEMY-01 | P2 | OPEN | Preserve lessons/readability; verify progress, i18n, exercises, accessibility |

## Exact changed modules in continuation

1. `src/components/charts/veto-auto-paper-live.css` — embed geometry; burgundy theme; close target 44; market provenance display (Paper terminal modal retained).
2. `src/components/charts/veto-auto-paper-live.tsx` — score claims fail closed; Paper market mode disclaimer. Server RPC, all fill arithmetic, risk logic unchanged.
3. `src/components/charts/veto-charts-context-panel.tsx` — source-bound Evidence no-selection flow and as-of object drilldown.
4. `src/components/charts/veto-charts-final-evidence-default.css` — scoped Evidence UI.
5. `tests/veto-charts-final-paper-embedded.test.mjs`, `tests/veto-charts-final-evidence-default.test.mjs`; included in existing `package.json` command `test:charts-ux-staging`.

**Checked earlier:** 23/23 manually-run source read-back assertions on connected GitHub files (read-only verification). **Not run:** Node test runner, TS typecheck, build, integration/SSR, screenshot QA, RLS/IPN and Render. GitHub Actions on earlier head ca73e54f was startup_failure with zero jobs; no green release gate. Do not represent source assertions as executable suite results.

## Next exact work in same PR (do not open a replacement project)

1. Finish remaining P0 code (especially signed-in account status, Paper structured provenance & source/market identity, source 402 recovery, unified CSS and responsive dimensions). Read latest branch HEAD before every write to avoid parallel-editor overwrite.
2. In an actual clone with working Node dependencies: `npm run test:charts-ux-staging`, `npm run test:charts-commerce`, `npm run typecheck:charts`, `npm run build:charts-review` and existing integrated browser test; never call a test PASS without its output and exact SHA.
3. Source-preserving browser acceptance on the **same exact commit**: 320,360,375,390,430,600,700,820,1024,1440px and Samsung Fold narrow/wide; screenshots of landing, terminal, Evidence, Paper/Bots, authenticated account, pricing/checkout, exchange, Eye Lite, Academy and Community. Real scrollWidth tests and keyboard/Escape/Android Back.
4. Two separate Charts-only test users: register→OTP→protected returnTo, owner-checked Paper, subscription history, source provenance, RLS; test one-time payment only through approved simulator/fixtures. No actual money or orders.
5. Record exact PR head, existing QA Render deploy (only after workspace and cost/permission confirmed), resulting screenshots, PASS/FAIL/BLOCKED matrix, rollback. **Keep Draft/NO-GO until all P0 pass and owner signs off visually.**

**Absolutely unchanged:** production domain/deploy, Render services/plans, Supabase DDL and live data, merchant activation, real trading, broker keys, institutional Intelligence, independent HELIX risk floors.


## Second continuation: member command and build evidence

- **Hosting verified read-only on 17 Nov:** Render LABS `srv-dbqctpl6e07s73eri20g` (veto-charts-live, free, autoDeploy off) latest live deployment `dep-dbthenp5efls73cn32lg` from exact `8814d805`. The connected Vercel project `veto-charts-v28-isolated-qa` is **not** the production hosting target; its automatic preview builds are failing and should not be used as a sign-off preview. No new project or deployment intentionally triggered.
- **Real build evidence** via Vercel build events on `405e8b8`: `npm ci` succeeded, `typecheck:charts` failed on unsafe optional URL array indices in `src/domain/veto-charts-account-route.ts` (TS2345, TS2322, TS18048).
- **Fix** `28f73bbe5ae37085116d189f5a9f8df5d4c81514`: explicit `candidate!==undefined` and `raw!==undefined` guards preserve exact safe returnTo/allowlist semantics. Later Vercel builds reach actual Node tests, demonstrating that earlier route TypeScript errors are gone.
- **New signed-in dashboard:** `src/components/charts/veto-charts-member-command.tsx/.css` `20b4fc9b` and `9b6bffcf`; account mount moved to `6e0bf23b`, one real owner-scoped PaperPulse promoted above legacy disclosure. `fca1a7fc` restores disclosure CSS without old marketing hero.
- **New source regression:** `tests/veto-charts-final-member-command.test.mjs` wired into existing `test:charts-ux-staging` (`8ef71d13`, `888b2a02`). New test execution not independently confirmed.
- **Vercel build evidence after TS guard:** Node test segment reported **285 passed, 3 failed of 288**, one failure explicitly `chart polling must reject a late resolved response after the 15s abort deadline` (test expects to locate an effect). Do not treat 285 passes as a successful build; identify other two failures from full logs and inspect expectations against actual implementation, without simply disabling tests.
- **Stage:** still **NO-GO**. No working Draft PR preview / no signed-in visual acceptance / no new Render deploy. Continue exact branch SHA; main domain remains previous production release.

## Continuation — source fixes and upstream isolation, 17 Nov

This entry records committed, **not yet release-certified** work performed on the existing Draft PR #847 after Work file limits were reached. No additional branch, QA service, Render deployment, migration, secret, merchant payment or LIVE trading flag was created/changed.

| Contract ID | Source result | Exact commit | Acceptance still required |
|---|---|---|---|
| EYE-01 | Existing `useVetoEyeLiveContext` preserves only previously validated responses when its public-source refresh fails, labels snapshots STALE instead of LIVE, enforces a 12s timeout, prevents late-response overwrites; source state signs remain fail-closed | `cc12718e80ed5496fda716e8a8a48f51748d5393`; source regression `70c9d3eca4477a8358158291e8496e552c4e9ad6` | Exact-SHA Node/TypeScript/SSR; loaded browser error/timeout/stale/refresh/mobile and HTTP 500 E2E; no PASS yet |
| RAW-INTERNALS-17 | Paper Bot main breadcrumb, hero, engine heading and selected research entry no longer advertise internal V75/VP-01 as product identity; LIVE orders explicitly labelled disabled and virtual research distinguished | `16d45ec5370044ba22b86068e3d67b20eeedacbd`; source regression `4cbfa8078ff60dea49833bb4a4a87e5bd1df2e3e` | Browser screenshot RU/EN/Fold; inspect other screens for exposed internal labels |
| DATA-01 | Render LABS app log on 16 Nov at 14:57:14 UTC includes `[VETO_PIPELINE_HEALTH] PUBLIC_PIPELINE_HTTP_402 Error`. Traced to `src/lib/veto-public-pipeline.server.ts` and `/veto_data_health_latest` REST query, **not** the separate Eye Lite news-context adapter. Supabase project `veto-decision-command-production` (institutional) reported `PAUSING` in connected status on Nov 17. Charts LABS2 production and QA reported `ACTIVE_HEALTHY`. | **Read-only finding, no code/DB migration** | Determine upstream 402 reason/renewal with owner; do **not** repoint institutional health to Charts DB or claim restored pipeline |

**Additional review facts:** Paper modal's source already included keyboard Tab trapping and focus restoration at the previous PR head; that logic was not rewritten. This review did not include loaded browser screenshots, real two-owner authentication, checkout/IPN, LIVE key testing, or runtime CSS computed proof. GitHub Actions on the new Eye Lite test SHA reported `startup_failure` (zero jobs), not PASS. Any former Render pipeline capacity warning must be re-checked before attempting a new QA build.

**Production guard:** Render LABS `veto-charts-live` remained on `8814d80543ef4700df2cfb4bf09b7aec2cc38141` at the last read-only check. Preserve this rollback point. Mission remains **DRAFT / NO-GO** for replacing production without exact-SHA tests, browser acceptance and owner sign-off.


## 17 November continuation: Landing, Account, V197–V201 recovery

Only one branch and one Draft PR #847; HEAD as of this document commit must be rechecked. Render LABS production `8814d805` untouched. No LIVE orders, merchant, paid invoices, Supabase or DNS change.

| ID | Code change / grounded source | SHA(s) | Test status / next acceptance |
|---|---|---|---|
| LAND-01, COPY-13, PRICING-CTA-15 | `veto-charts-v86-landing.tsx` adds coherent market→thesis→evidence→risk→Paper narrative, clearly-labelled **illustrative** WAIT, distinct Paper/HELIX, links to working existing routes, four mobile CTA destinations. `veto-charts-v109-cinematic-research.css` scoped Obsidian/Burgundy/White visual layout and responsive/reduced motion. Existing actual chart preserved. | `42665075`, `43fea0df`, `397dffed` tests in `v106-landing-rebuild.test.mjs` | **SOURCE_CHANGED / OWNER_GATE / BROWSER_BLOCKED**. Screenshots, render, RU/EN CTA verification, no global overflow. No owner-approved production-landing redesign; do not deploy yet. |
| NAV-01, MICRO-01 | `veto-charts-account.tsx`: mobile More closes on Escape and outside pointer tap; focus returns to trigger; one Exchange destination (duplicate removed), Paper scrolling respects reduced motion. Scoped 44px and burgundy focus style in `veto-charts-v172-account-workspace.css`. | `77bfed6f`, `d45c628e`, `044ac44a`, `97d64fa`, `33c9ff69` | **SOURCE_CHANGED / BROWSER_BLOCKED**. Actual authenticated Fold, Android Back, keyboard and screenreader still needed. |
| NAV-01, CHART-01, SHEET-01 | Restored previously deleted **V197–V201** chart interaction from V206 source: Lens-trigger focus/Escape, conflict dismissal of Decision HUD, Mode/More separate controlled state and actual responsive overflow menu, historical Time Machine collision control. Fixed TS2552/TS2304 from initial isolated source patch by importing V206 existing terminal chart actions. Scoped CSS V194/V197/V198 restored; no market/order changes. | `df886070`, `2fee3fb`, `1a609306`, `21639dc6`, `dd24a1bc`, `855c9d85` | **INTEGRATION RECOVERY / CI RUNNING**. Earlier exact-SHA `df886070` failed typecheck; `1a609306` passed typecheck but 5/93 UX tests failed (down from 17/92 on earlier source). `855c9d85` passed 92/93 with last V195 style test failing. Current run must be checked. |
| DATA-01 / V195 | Restored V206 missing styles for visually distinct indicative MID vs last closed candle, stale/error source caption and mobile legibility in `veto-charts-v53-mid-guide.css`. Did **not** change price source, execution, candle or ledger logic. | `89e2abee` | **SOURCE_CHANGED / EXACT-SHA CI IN PROGRESS**, prior V195 failure identified and corrected; no browser screenshot yet. |

**Strict release status**: latest source edits are not production acceptance. A green `test:charts-ux-staging` alone is insufficient: require entire TypeScript/Node/SSR/commerce/market/UX gate, real React Playwright screenshots across 320–1440 and Galaxy Z Fold narrow/wide, two-owner RLS/OTP, and owner's visual approval. Ensure no newer concurrent HEAD before merging or writing. No change to Render production SHA until GO.


## 2026-11-17 / Render LABS focus: split bootstrap and fix QA navigation

- PR #847 continues on \`fix/veto-charts-final-work-20261117\` without merging or switching any production service. The real Render LABS \`veto-charts-live\` remains on base \`8814d80543ef4700df2cfb4bf09b7aec2cc38141\`. Do not infer production readiness from a single static build.
- **BOOTSTRAP-V48:** \`bc28f725\` changes the _existing_ \`review/charts/main.tsx\` (no replacement project) from eager to lazy Community/Moderation JavaScript. All six corresponding CSS files remain eager because older static CDN preview had dynamic CSS preload failures. **Actual build result:** on SHA \`bc28f725\`, \`npm run build:charts-render\` advanced past \`test:charts-bundle-v48\` to browser probe; V48 no longer blocked the build. This confirms V48 size gate at that SHA, **not** real-world Core Web Vitals.
- **QA route:** \`b291dd2a\` named-exports the existing deterministic \`RiskCheck\` component without changing risk math; \`7a7e2f64\` adds a deferred \`/risk-check\` static review route so the new landing CTA has a destination on Render static QA, and \`471bf84a\` enforces that route with a source contract. Nothing in the actual order-admission engine was relaxed.
- **Regression prevention:** \`8d67020a\` adds a source contract to the V207 suite verifying deferred Community JS, eager static CSS and both Community routes. Source checks on SHA \`471bf84a\`: 11/11 contract predicates observed in GitHub. These do **not** replace running a browser.
- **Current independent browser blocker:** the isolated CI runner downloaded Playwright Chromium but could not launch \`chrome-headless-shell\` because the OS lacks \`libnspr4.so\`. The receipt correctly reports \`CHROMIUM_SYSTEM_LIBRARY_MISSING\`, \`productionQa: NOT_CERTIFIED\`, and the release gate remains BLOCKED. **Do not disable this gate or claim QA PASS.** GitHub Actions runs on this branch presently show \`startup_failure\`, so these are not usable browser proof either.
- **Next release gate:** exact current HEAD full build and Chromium on an image with required system libraries; test render/link behavior including \`/risk-check\`, mobile 320/390/430/Fold, Auth/OTP, Paper/HELIX, no viewport overflow; preserve separate Charts Supabase, disable LIVE order writes, merchant lock and hold for owner visual acceptance.


## Landing visual motion tranche / 17 Nov

Scope: existing React landing and V87 deterministic SVG preview only; no redesign branch, paid build service, merchant flag, venue adapter, execution engine, Supabase migration, or Render production deploy.

| Requirement | Committed source | Evidence and remaining acceptance |
|---|---|---|
| LAND-01 / premium first fold | `da254b6b`: viewport-aware `IntersectionObserver` on six product sections, SSR-safe visible fallback and reduced-motion guard; `2198b51e` adds timed hero typography/chart entrance, Burgundy proof rule, section transitions and subtle card motion; `a2d21413` removes expensive animated brightness filter and fixes reduced-motion CSS selector. | CSS/React source verified. Real screenshot comparison in RU/EN at 320, 390, Fold narrow/wide and 1440 still **BLOCKED**. |
| LAND-01 / real interactive preview | `b1e7441d`: decorative demo scanner Burgundy, semantic rising green/falling red candles unchanged, V87 timeline/proof logic unchanged. | Verified source and updated legacy V89/V90 tests (`acd01c37`, `6839b42e`, `c28bbff9`). Do not interpret historical test token assertions as approval of coral brand. |
| MICRO-01 / Fold touch ergonomics | `01e6cfc6` applies mobile 44px tap targets to timeframe, replay and fullscreen preview controls. | No physical Fold gesture/scrollWidth proof yet. |
| ACCESSIBILITY / user preferences | First fold animate-once choreography, contrast/focus inherited from existing VETO theme; reduced-motion users and browsers without `IntersectionObserver` see fully rendered content. Platform hover animation uses `backwards` fill (`d78ce359`) so finishing an entrance animation does not disable hover states. | 13/13 direct source predicates verified on intermediate HEAD, **not** runtime browser or WCAG sign-off. |

Important: build at `b1e7441d` reached V89 and failed one obsolete assertion expecting the decorative scanner `stroke="#ff553d"`; V89/V90 contract updates are now committed on this same branch, preserving bearish candle red. The exact final SHA must pass the build, genuine Chromium, then owner must visually approve the landing. Keep PR #847 **DRAFT / NO-GO** until release gates pass.


## Pricing mobile navigation and palette tranche / 17 Nov

- `34f058f2`: Existing membership React mobile navigation has exactly four meaningful, distinct actions (Terminal, Paper Bot, Eye Lite, Pricing anchor) instead of six horizontally scrolling links. Signed-in flow, plan selectors, checkout guards and prices are unchanged.
- `5ad8430c`: Scoped membership-brand CSS aligns header, tier highlights, checkout CTA and active cycles to Obsidian `#0A0A0C`, Burgundy `#681A2B`, White `#F5F5F6` with readable accent derivatives, while keeping server-side per-SKU payment availability and legacy institutional CSS boundaries unchanged. The mobile nav uses four equal columns with >=44px targets down to narrow Fold widths.
- `83efc217`: Adds source contract verifying all four URLs, no old Academy/Community overflow links, 44px tap targets, color tokens and unchanged `canCheckout`/`availablePlans` gate.
- **State:** SOURCE_CHANGED / QA_BLOCKED. Required: current SHA Node/typecheck/SSR, authenticated pricing/button browser screenshots at 320/390/430/Fold, RU/EN, correct CTA routes, no unauthorized HELIX checkout; owner's visual sign-off remains mandatory. Do not turn on payments or deploy production from this source-only tranche.


## P0 Paper data-truth continuation / 17 Nov

All changes below are in existing Draft PR #847 and isolated to the existing forward Paper Bot, its CSS and pre-existing regression suite. No worker, SQL, RLS, venue adapter, real order, payment or Render production changes.

| Contract | Source changes | Verification / remaining gate |
|---|---|---|
| PAPER-STATE-03 / PAPER-LAYOUT-02 | `d89ec9f2` + `826e4eb2`: explicit server-unavailable/no-run sections; no synthetic $0 P&L, 0% drawdown, `FLAT`, BTC server balance or default WAIT on empty data; branded accessible 320px-compatible empty card. | SOURCE_CHANGED; actual Fold screenshots and empty/error/offline real responses still unverified. |
| SECURITY / OWNER ISOLATION | `ec572613`: identity recheck fail-closed clears private runs, owner, selected fill before async authentication callback; generic RU/EN read errors hide raw RPC and owner details. | SOURCE_CHANGED; two-user OTP/RLS tests still not run. |
| PAPER-PROOF-08 | `68dfd4b3` + `97f73c47`: win rate now clearly scoped to loaded closed fills, drawdown correctly labeled CURRENT distance from persisted peak rather than false lifetime MAX, attached compact methodology note; null must not look like zero. | SOURCE_CHANGED; no return/accuracy claim or history completeness claim. |
| PAPER-IDENTITY-07 / RISK | `640794e7`: unknown server strategy/risk keys no longer masquerade as GUARDED/BALANCED. Existing explicit new-bot creation defaults unchanged; unknown persisted run marked unverified. | SOURCE_CHANGED; no server risk/admission edit. |
| DATA-QUALITY / chart | `5f466e71` + `c7b49b66`: positive finite complete reference candles, valid UTC/tick/price eligibility for plotted fills, real only equity ticks, genuine no-mark empty state, null/bool/blank number rejection; missing fill P&L excluded from the *loaded* win-rate numerator/denominator and does not get green styling. | SOURCE_CHANGED; replay/ledger tests in full exact-HEAD build not available. |
| TESTS / regression | `0190fb73`, `de1b3986`, `0b68a946`, `8c924faf`, `cc9ee69e`: updated existing `tests/veto-charts-final-paper-embedded.test.mjs`, including 5 additional tests. Direct static evaluation of the 61 new match/not-match contracts against fetched GitHub source: **61/61 match** at reviewed SHA. | This is SOURCE ASSERTION only, **not** Node/Vitest/React/browser test execution. Exact-head CI remains unverified. |

**Release gate:** Current exact SHA as above remains Draft / NO-GO. The connected Vercel QA project is rate-limited (build-rate-limit), so CI cannot validate latest edits. Render LABS `veto-charts-live` last observed LIVE on `8814d80543ef4700df2cfb4bf09b7aec2cc38141` and untouched. Finish real browser/mobile/OTP checks before merge or production; no silent deployment.


## 17 Nov / nested Paper accessibility and Account canonical routing

The following code is in the **same Draft PR #847**, not an isolated Vercel production. The actual Render LABS service and two independent Supabase databases must remain untouched until the final release gate.

| Area | Code / commits | Evidence | Remaining |
|---|---|---|---|
| PAPER-MODAL-10 / keyboard | \`c0bb11c3\` restores the correct focus chain from standalone Paper -> nested Settings/Auth -> Paper (or embedded Account), intercepts Escape on the top dialog before terminal handlers, and avoids restoring focus to the page behind the modal. | Exact source matches in the new regression block in \`tests/veto-charts-final-paper-embedded.test.mjs\`. | Real keyboard/Android Back, Escape, overlay close and actual focus audit on Fold |
| PAPER-FOLD-11 / accessible sheet | \`905d8eb4\`: sticky settings header and close button while scrolling, safe-area-aware login, bounded scroll and motion preferences, still scoped to Paper. | Test selectors and 44px close controls cross-checked. | Physical narrow-screen viewport and keyboard overlay QA |
| ACCOUNT-ROUTE-12 | \`3830a12f\` + \`8ff99a46\`: exact \`/account\` and \`/account/\` support with one shared path validator. Preserves tab/run returnTo for email login while rejecting \`/account//\` and foreign destinations. \`9034288e\` adds precise navigation and Back/Forward regression. | Source predicate checks performed. | Browser OTP and real history stack test with two accounts |
| PAPER-NETWORK-13 | \`31c55be2\`: separate read-verification flag prevents stale or failed server reads from displaying \`SERVER HEARTBEAT\`; records remain visibly historical, no fabricated execution. \`6fbfc348\`: block Start/Pause/Resume control commands when read state is unverified. \`eba973da\`, \`36d5dec7\`: network and risk-guard tests. | Local fetched-source regex checks: **49/49** for new modal, network and route assertions at \`36d5dec7\`, plus 7 direct source invariants. **Not** a running React UI or TypeScript build. | Connectivity/recovery and race QA with browser and server receipts |

**Strict release rule:** Last checked CI is unavailable due Vercel QA build-rate-limit and GitHub Actions startup failure; prior Chromium runner was missing \`libnspr4.so\`. No green exact-head build, no mobile screenshots, no two-user session acceptance or owner visual sign-off: **DRAFT / NO-GO**. Do not deploy this PR to Render production or enable live orders/payments while these are missing.


## CHART-TIME-14 / Evidence as-of revalidation / 17 Nov

| Audit requirement | Actual code | Evidence | Pending acceptance |
|---|---|---|---|
| ACTIVE must not imply a perpetual live level | `8bd7dd34`: pure `src/domain/veto-charts-object-review.ts` calculates the next expected candle-close review for the five supported intervals, returns REVIEW_DUE when its expected boundary passes, SOURCE_UNVERIFIED on bad input and CONTEXT_MISMATCH for a stale selected object. It never changes chart objects, price feeds, orders or future bars. | A six-case isolated Node TypeScript-stripping smoke run passed **6/6**. The tested local helper's Git blob SHA `d8996cf8c0f1c4d8a5edce7da004b0342dbfa158` was independently checked against GitHub `fetch_file.sha` and is **byte-identical** to `src/domain/veto-charts-object-review.ts` at this branch. This still does **not** prove a full React/SSR build. | Same-HEAD integrated test and real browser refresh/clock/source audit |
| Evidence selected-object passport | `ccea60a3` places a provenance-bound selected-object receipt in the actual Evidence Inspector; shows last available closed bar UTC, the *estimated* next review UTC, and explicit warnings that this is not a recorded future observation. Replay shows HISTORICAL_ONLY and never exposes the subsequent bar. `39990b66` adds Obsidian/Burgundy mobile responsive CSS. | Readback 10/10 source predicates, mobile / reduced-motion CSS included. | RU/EN/Fold visual review, market-source failure simulation |
| Mobile Evidence focus and Android tab resume | `ce42a064` closes Tab escape gaps on missing/focus-lost controls, respects nested Escape handlers, restores only connected previous focus. `33020b05` rechecks the display clock on visibility change and announces review-state changes accessibly. | Test contracts extended in `7b77fbdf` and `fbf02858`; direct readback of new source-match assertions **30/30**. | Real Samsung Fold, Android Back, soft keyboard and 20 open/close cycles |
| Executable regression added | `85fcc797`: four new cases in existing `tests/veto-charts-final-evidence-default.test.mjs` including the five intervals, replay no-lookahead, stale source and context mismatch. No duplicate test runner/project. | Source readback matches; exact HEAD Node test suite/TypeScript/SSR integration still not run. | Mandatory before merge |

**Strict release gate:** these are code changes in Draft PR #847, **SOURCE_CHANGED / QA_BLOCKED**, not acceptance or owner visual sign-off. Do not merge to release or switch the Render LABS production service while browser verification, two-owner Auth/RLS, billing and other P0 tasks remain unresolved.

## CHART-OVERLAY-01 / Mode and More keyboard continuation / 17 Nov

- `e6bbc120`: Both existing menu Escape handlers in `src/components/charts/veto-terminal-v18.tsx` now respect an already-handled key event and stop propagation when they own the dismissal. Selecting a display mode closes Mode and restores focus to the real trigger. No new route, market-data adapter, trade permission or extra modal was introduced.
- `9cf95361`: A new regression in the already-wired `tests/veto-charts-v201-overlay-mode.test.mjs` checks independent Escape ownership, native focus restoration and preserved Mode/More toggles. Source readback confirms **two** Escape guards and **two** propagation stops; four new regex predicates match.
- **State: SOURCE_CHANGED / QA_BLOCKED.** Require browser keyboard/mouse/touch screenshots, Android Back, Mode→Evidence, More→Time Machine and no HUD collision on 320/390/Fold/1440. Real user acceptance and exact-SHA CI remain mandatory.



## PAPER-AUTH-CONTINUITY / 17 Nov

**Scope:** Same Draft PR #847. Source-level auth UI and Paper client only; no Supabase Auth config, production SQL/RLS, independent Intelligence database, exchange order, merchant, token or credential changes.

| Contract | Committed implementation | Verification | Not yet accepted |
|---|---|---|---|
| ACCOUNT-SESSION / avoid phantom logout | `a705221c` introduces pure `vetoPaperSessionAction` comparing stable authenticated owner ID; `8b0de5dd` applies it before clearing runs on Auth events. Same-owner `TOKEN_REFRESHED`, `INITIAL_SESSION`, `SIGNED_IN` and `USER_UPDATED` preserve selected private bot and ledger; `SIGNED_OUT`, null-session and owner A→B still revoke synchronously, abort generation and clear picked fill. | **13/13** isolated Node transition checks executed against byte-identical TS source, Git blob `91224b15416bac7d0ef0a6e1ab68ebe0aed2b619`. `521f7f63` adds three tests to the existing `tests/veto-charts-final-paper-embedded.test.mjs`. | Real two-account login/logout/token-renewal, RLS, SMS/OTP and browser screenshots |
| PAPER-PUBLIC-LIST / partial feed failure | `2e7f1f53`: when optional public-bot RPC fails, hides stale public rows, retires the old public selection and shows a source-degradation notice without rejecting independently verified private/observer reads. `a66fc5f8` scopes its Burgundy 320px/Fold layout. `0a36a4a0` avoids saying private data was verified before sign-in. | `acf95288`, `99e9d51b` add/update source regressions in the same existing suite. | Simulate separate successful and failed RPC responses in authenticated browser; ensure no ghost public rows |
| PAPER-CONTROL / delayed RPC owner-switch | `ad10928e`: captures command owner and rechecks exact Charts getUser() identity after the virtual-control RPC and before START result selection or journal refresh. Discards stale A-session replies after switching to B, preserving server RLS. `5932ec7c` adds regression to existing Paper tests. | GitHub fetched-source readback of **139/139** match/not-match predicates across the existing Paper suite at reviewed SHA and 7 direct source invariants. **Static assertions only**; not a full Node/React/SSR/DB suite. | Two-owner slow RPC test with auth switch during response, Playwright proof; no live orders |

**Release gate:** these changes are **SOURCE_CHANGED / QA_BLOCKED**, not production approval. Existing Render LABS live SHA must remain unchanged. Exact-HEAD TS/Node/browser, provider-error recovery, cross-account RLS/OTP and visual acceptance remain mandatory. Connected Vercel QA build-rate limits prevent assuming current CI PASS.


## PAPER-TRANSPORT-14 / fail-closed SQL-shaped RPC admissions (17 Nov)

| Contract | Implementation | Evidence | Still pending |
|---|---|---|---|
| PAPER-DATA / malformed nested ledger | `438ab6d6` new pure `src/domain/veto-charts-paper-transport.ts` validates each source-run and its `fills[]`/`ticks[]` entries before React, SVG and per-fill stats read fields. Rejects invalid dates, nested null objects, wrong execution action, missing/nonfinite market/fill prices, missing capital and malformed numeric values; preserves nullable fill P&L as unknown. `7b77ca1c` hooks it into existing private and public RPC readers. | Isolated executable V8 validation of the actual GitHub file (TS annotations stripped, exact file blob `6cd9a8091cb399618a27ac4de1301ef61b543fa3`) passed **19/19** test cases. New Node fixtures committed to existing test suite by `7f9c8eb4`. No full application TypeScript/browser run. | Real malformed-response tests in Playwright/Node, verified no crash or false P&L. |
| PAPER-RPC / truthful empty account | `f3d7767c` distinguishes the original private `{mode:"FORWARD_PAPER",runs:[]}` and public Arena `{runs:[]}` envelopes as actually defined in the migrations. Unknown/malformed envelopes and any bad private row now fail closed with `PAPER_UNVERIFIED_DASHBOARD` rather than reporting an empty account. Public malformed responses clear old choices, retaining independently verified personal runs. | Cross-read `20261108174000` and `20261108194500` SQL migrations; positive and negative synthetic fixtures. `9933d31e` updates one obsolete inline-validation assertion. | Exact-head full Node + TypeScript, separate public/private backend RPC fixtures. |
| PAPER-OBSERVER / degrade independently | `6184ba4a`, `2febc860`: a failed observer RPC cannot block personal Dashboard. Only `public_observer=true` valid run or exact `{mode:"FORWARD_PAPER",status:"UNAVAILABLE"}` sentinel can be accepted. Old observer data is hidden with a Burgundy source-status notice. `d2e0983d` adds regression. | Direct GitHub readback of existing Paper source regex conditions: **154/154** matched at reviewed SHA; 8 direct source invariants matched. This is not a Playwright/browser test. | Signed-in private account with deliberately broken public observer, then recovery; two identities. |
| PAPER-EXPLAIN / no invented WAIT | `7b77ca1c`: no-run Decision Explain no longer uses default `WAIT` or fabricated waiting reason; only server fields or explicit UNVERIFIED/no-decision copy. | Static source tests and readback. | Actual empty/error/observer screenshot acceptance in RU/EN at 320px and wide displays. |

**Guarded Fusion contract confirmed:** The original `20261108174000` control allowlist lacked `VETO_GUARDED`, but the subsequent migration `20261108190000` explicitly added it. Do **not** alter strategy defaults or database permissions based on obsolete original SQL.

**Release status: DRAFT / NO-GO.** No Render LABS deployment, database migration, exchange order or billing change authorized. Exact-HEAD integration/TS/SSR, buyer flows, source-response browser QA and Fold owner sign-off still missing.


## ACCT-RESUME-19 / Saved-chart continuity and Fold legibility · 17 Nov

**Same existing Draft PR #847; no production/Render/Supabase/billing/order write.**

| Source issue | Actual changed file / commit | Source evidence and remaining gate |
|---|---|---|
| "Continue research" displayed the saved timeframe but linked only to the saved symbol | `cff98a18` — `veto-charts-member-command.tsx` now uses the existing validated `chartLinkForSavedWatch(symbol, interval)` and falls back to the verified symbol only; it no longer shows an invented 4h interval | Exact source readback confirms both allowlisted helpers and truthful display; TypeScript, real navigation after refresh, invalid-interval fallbacks and Fold browser QA still required |
| Old overview disclosure also lost interval | `fccb7a02` — `veto-charts-account.tsx` reuses the same pre-existing validated watch URL for its secondary resume CTA | Legacy/new CTA continuity must be clicked in authenticated browser, including saved 1m/5m/4h links |
| Narrow account elements and tiny labels | `f4591140` — `veto-charts-member-command.css`: <=520px metric/action cards use one column; account-settings CTA minimum 44 CSS px; key descriptive labels raised to 12px | CSS source readback only; no 320/360/390/430/Fold measured `scrollWidth`, focus, contrast, reduced-motion, screenshots or touch acceptance |
| Regression contract | `f16c3d23` — `tests/veto-charts-final-member-command.test.mjs` checks new URL continuity and mobile rules | Assertions committed and source-read, **not** a completed Node test suite or a browser PASS |

**Status: SOURCE_CHANGED / QA_BLOCKED.** The release remains Draft / NO-GO; next test on the exact current HEAD: `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render`, then signed-in Galaxy Z Fold E2E. Other P0 gates remain open and owner visual approval is still required.


## BILL-READOUT-21 / Exact per-SKU availability, renewal & response integrity · 17 Nov

**Scope:** Same Draft PR #847, consumer Charts UI and two pure read-only domain guards. No production Render deployment, Supabase migration, new payment creation, secrets, merchant flag, HELIX activation or real orders.

| Issue / release contract | Committed fix | Verification / acceptance gap |
|---|---|---|
| BILL-AVAILABILITY-06 / misleading public merchant readiness | `7d9e44ad` adds `src/domain/veto-charts-billing-availability.ts`: rejects malformed/unready payloads; returns ONLY listed PLUS/PRO/HELIX SKUs with duplicates removed; excludes Research and unsupported SKUs | Exact Git blob `c10b3038545a395a259d42057652a16de8771aa9` independently strict-TypeScript-checked and exercised with **17/17** isolated live Node behavior assertions covering the two helpers. Full app CI NOT VERIFIED |
| BILL-UI-01 / pricing FAQ & commercial label untruthful with HELIX-only readiness | `53208f06` makes the Charts `/pricing` storefront live only for actual PLUS/PRO allowlisted plans; FAQ names the exact purchasable Charts plans, never falsely claims both are for sale or mistakes HELIX for Plus/Pro. No new checkout | Source read-back; browser RU/EN / 320–1440 / Fold and official merchant simulation needed |
| BILL-ENGINE-03 / renewal path could use mismatched billing cycle or disabled SKU | `30f33262` constructs only validated, enabled plan+cycle renewal hrefs; annual HELIX, legacy/unknown cycle, unavailable plan all fail closed. Gateway readiness remains required | Standalone exact-source behavior tests; test real paid active/expired/last-7-days owner fixtures with payment gateway disabled |
| BILL-READOUT-21 / malformed billing JSON could crash or misstate membership | `2205eb7e` adds `src/domain/veto-charts-billing-readout.ts`; `5dd0ba01` checks snapshots before displaying, without interpreting an unverified response as revoked/FREE. Known-correct active membership is separate from invalid optional order/notice rows. `d9b3bebe`, `0822f16f`, `382e2fd5` preserve actual HELIX→PRO entitlement mapping while retaining **HELIX** paid SKU identity and monthly-only contract | Exact final Git blob `95a16c2dc69ad7168dc56ab47cfa29d3136b2e99` strict-TypeScript-checked with **21/21** isolated Node behavior assertions (including HELIX paid SKU preserved under PRO entitlement). No authenticated database/RLS browser run |
| BILL-SEMANTICS-05 / unknown notification falsely claimed verified payment | `909494d3` displays unknown billing notice types as unverified events instead of automatically saying payment confirmed | Event-kind fixtures, signed IPN and refund UI still require QA |
| Regression contracts and UI integration | `65293e11`, `e160dfd4`, `4d0df0e5`, `ddd5b8ea`, `4dc2e589` update existing `test:charts-commerce` test files for precise SKU, HELIX identity and paid readout semantics | Final source read-back: **21/21** targeted checks against PR head `4dc2e589`. This is NOT an execution of the full test:charts-commerce / TSX typecheck / browser suite |

**Server cross-check:** `src/domain/veto-charts-tier-access.ts` maps a valid HELIX membership to effective PRO capabilities. `src/lib/veto-charts-billing.server.ts` still reports the original `membership.tier = HELIX` separately, with `recurring:false`. The client must NOT confuse capability tier with paid SKU or claim unknown billing events are verified.

**Current gate:** DRAFT / NO-GO. The last read-only Render LABS check still reports live SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141` (service `srv-dbqctpl6e07s73eri20g`). GitHub commit status for `4dc2e589` reports the isolated Vercel QA `build-rate-limit`, not TypeScript/build acceptance. Do not merge, change domains, activate merchant, or enable LIVE until all P0 checks, authenticated cross-owner tests, exact-SHA SSR/build/Node gates, Fold screenshots and owner's visual approval pass.


## BILL-UI-01 continuation / Pricing density and SKU-consistent commercial copy · 17 Nov

**Context:** Existing Final Mission contract requires one readable Charts pricing comparison, separate optional HELIX, no invented payment readiness, visual Obsidian/Burgundy/White and a compact, usable Fold layout. No new design system, SKU, billing semantics or Render service was created.

| Scope | Change in same PR #847 | Evidence / unverified |
|---|---|---|
| Commercial copy accuracy | `7699794d` makes the pricing description RU/EN reflect the exact PLUS/PRO SKU allowlist when merchant readiness is returned. When no listed Charts plan is ready, the original proposal text remains. It does not infer Charts readiness from an independent HELIX SKU. | Source read-back: `pricingDescription=chartsCheckoutReady` drives visible `/pricing` description, existing exact per-SKU server gate and checkout `returnTo` left intact. No payment invoked. |
| Card height / typography / mobile density | `018cdf95` adds a tightly scoped last CSS layer to existing `veto-charts-membership-brand.css`. Removes oversized `min-height:508px/475px` inherited cards with a more compact natural-height grid, keeps four plan/feature rows and original status/price; 13px list copy, >=48px purchase tap target, mobile one-column <=620px. Founding card becomes shorter but all copy/status intact; VETO Burgundy `#681A2B` retained; no shared style selectors. | Scoped source readback only: no computed CSS/actual screenshots, no keyboard/screenreader, no RU/EN 320/360/390/430/Galaxy Fold screenshot approval. **NOT visually certified.** |
| Regression | `1323314f` adds assertions in the existing `test:charts-commerce` included source test for truthful per-SKU text, scoped brand and responsive card density. | Exact-HEAD GitHub readback: **17/17** source assertions matched at `1323314f`. This is NOT an executed Node/TypeScript/React/browser PASS; no end-to-end checkout or two-owner test. |

**Final scoped CSS follow-up:** `f116cdbd` uses compatible `calc(0px - var(--vc-price-pad))` header inset; `e3f25534` pins it in the existing regression suite. All screenshot/actual browser gates remain pending.

**Release gate remains: DRAFT / NO-GO.** Obtain exact-HEAD executable `npm run test:charts-commerce`, `npm run typecheck:charts` and `npm run build:charts-render`, then visual acceptance of `/pricing` at 320/360/390/430/600/700/820/1440 widths, reduced motion, keyboard focus, charts paid-disabled and exact SKU readiness fixtures; owner must approve before production. Preserve current Render LABS LIVE SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141`. No automatic merchant, migration, real trading or production change.


## PAPER-PULSE-23 / Private Paper overview session, readout and recovery · 17 Nov

**Scope:** Existing Draft PR #847, existing Charts account `/account?view=overview` and existing V129 owner Paper parser. Does not modify worker scheduling, server SQL/RLS, API contracts, private Intelligence data, merchant authorization, Render, real orders or terminal UI.

| Contract / verified defect | Source change in existing branch | What was checked / remaining gate |
|---|---|---|
| PAPER-PRIVATE-ENVELOPE / a malformed or mixed public/private dashboard was silently parsed as an empty personal list | `ab1b3933`: `parseVerifiedPrivatePaperPulse` in existing `veto-charts-v129-paper-dock.ts` requires the private `FORWARD_PAPER` envelope, full nested Paper transport validation, and **every** run `public_observer=false`. The old general-purpose parser's public-row filtering remains unchanged for its existing V129 consumers | Exact Git blob `b0fc13459f0d28460d92731d2f16590fac029d0f` cross-read with main Paper RPC and transport. Executable fixture added to existing `test:charts-ux-staging` file. Node and real private RLS not executed. |
| ACCOUNT-SESSION / ordinary token refresh blanked Pulse ledger and flashed loading | `c5e2c035`: V125 Paper Pulse uses the **existing** `vetoPaperSessionAction`; retains the already RPC+getUser verified owner on same-user `TOKEN_REFRESHED/INITIAL_SESSION`. Actual A→B/signout synchronously clears identity/private rows, increments request version, verifies `getUser` before and after owner RPC | Source checked against existing VETO Paper Bot session helper. Real A/B browser auth, delayed RPC and token refresh still required. |
| PAPER-ERROR / raw SQL or PostgREST errors displayed in customer workspace | `c5e2c035`: map errors to two fixed UI-safe states; neither internal error message nor owner identifiers rendered. A failed private dashboard cannot be described as verified empty or running. | Source check confirmed no `reason:e.message` or `{state.reason}` display; inject malformed/403/5xx network responses in browser for acceptance. |
| PAPER-RECOVERY / no scoped retry after RPC failure | `e5a4e5b8`: retry button re-runs the existing owner-verifying effect rather than restoring previous balances. `1c217262` adds scoped Burgundy `>=44px` touch button, focus-visible style, and Fold-width wrapping | Source readback only; pending real 320/390/Fold screenshot, keyboard Tab and retry while ownership changes. |
| Regression / account release gate | `fd6b6498`, `04f35175`: added executable synthetic owner-only envelope fixtures, malformed nested rows, public/private contamination, owner continuity/source assertions, retry and focus checks to existing `tests/veto-charts-final-paper-embedded.test.mjs` | **22/22 targeted GitHub source assertions** passed at PR head `04f35175`. **Do not interpret as the Node suite having passed.** |

**Release status remains DRAFT / NO-GO.** Next exact-HEAD gates: `npm run test:charts-ux-staging`, `npm run typecheck:charts`, appropriate Render build candidate, authenticated Two-owner A/B with token refresh, 60s poll, malformed/missing RPC fixtures, actual Fold portrait/landscape screenshot and owner's visual sign-off. Keep Render LABS LIVE SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141` unchanged; never auto-merge or enable live orders.


**Exact-head CI evidence (17 Nov):** GitHub Actions run `44110424965` associated with `e6aae40d` finished `startup_failure`, with **0 jobs** returned (no test actually ran); separate Vercel QA commit status is `failure` with provider `build-rate-limit`. This is infrastructure-gated, not proof that the new Paper tests pass or fail. On the last read-only check Render LABS remained LIVE on `8814d80543ef4700df2cfb4bf09b7aec2cc38141`.


## PAPER-DEEP-LINK-24 / Verified owner navigation hint without polling hijack · 17 Nov

| Symptom | Fix | Evidence / pending |
|---|---|---|
| A customer opens private Bot A from `/account?view=bots&run=A`, manually selects private Bot B, then the 20-second Paper poll forcibly reselects A | `5efbe27f` in the existing `veto-auto-paper-live.tsx` preserves user choice after the **first** validated private owner response. The hint is keyed by owner ID and incoming URL run ID; applied again only when owner changes or the URL hint changes. A new run ID is never selected unless it exists in the freshly verified private `runs` array. Server `getUser` identity recheck and RLS are unchanged. | `b7ce6ff1` adds regression to existing `tests/veto-charts-final-paper-embedded.test.mjs`; **11/11 source invariants** checked at reviewed SHA. Full interactive test still needed: login A, click Bot A deep link, manually select B, observe >=2 poll cycles, change URL hint to C, sign out/in as owner B and verify no private leakage. |

**Release gate:** SOURCE_CHANGED / QA_BLOCKED. No deployment or merge approved. Exact-head Node/TS/browser and Fold owner acceptance still required.


## PAPER-POLL-25 / Non-overlapping Paper refresh and real parser regression · 17 Nov

**Problem:** An authenticated Paper Bot request involves multiple asynchronous RPCs and current-owner checks. A new silent 20-second tick previously incremented the same request generation while an earlier read was still pending; repeated slow RPCs could therefore prevent a completed read from ever updating the interface. The 60-second account summary had the same overlapping-refresh pattern.

| Item | Existing branch change | Evidence |
|---|---|---|
| PAPER-20S / main bot | `9155245f` adds `activeRefreshRef`: silent timer polls return without invalidating a running request; explicit refresh may supersede it; actual owner-change immediately invalidates generation and releases the in-flight slot; only the latest request clears its spinner and in-flight reference | GitHub current-source read-back and ordered guard assertions. Main full React behavior still requires mocked-clock/browser test. |
| PAPER-60S / account Pulse | `a3dd61a9` adds effect-scoped `activeRequest`: interval polling skips while a private owner read is running. Owner switch increments request generation, frees active slot and schedules exact owner recheck; retry mounts a new effect. | Source read-back; browser slow-RPC, A/B auth and retry remain unverified. |
| Regression | `e21c6912` adds a test to the already-wired `tests/veto-charts-final-paper-embedded.test.mjs` checking generation safety, manual refresh, owner invalidation, interval scheduling and explicit retry. | **16/16** focused current-GitHub source assertions passed at `e21c6912`; this does not mean CI or the full Node test suite passed. |
| Independently executed parser check | In the local isolated Node 22.16 harness, `veto-charts-paper-transport.ts` and `veto-charts-v129-paper-dock.ts` were copied from PR and verified by Git blob hashes `6cd9a8091cb399618a27ac4de1301ef61b543fa3` and `b0fc13459f0d28460d92731d2f16590fac029d0f`, respectively. | **6/6 actual Node tests passed:** verified empty vs malformed, real private run, old generic public-filter compatibility, corrupted/public-mixed payload rejection, stale heartbeat, unsafe run-link rejection. These execute the exact hashed pure source files, **not** React, full Paper UX, Supabase RLS, production data or full build. |

**Status:** SOURCE_CHANGED / PARTIAL_TEST_PASS / QA_BLOCKED. PR remains Draft. Required: full `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render` on the exact HEAD, slow-network/manual-refresh tests using browser clock, two-user auth switch and Fold portrait/landscape acceptance. Never merge or deploy while CI startup and Vercel limits remain unresolved. No server RPC mutation, migration, payment activation, trading enablement or Render production change was made.


## PAPER-RPC-DEADLINE-26 / Bounded owner/public RPC reads · 17 Nov

**P0 verified source risk:** Single-flight 20s / 60s polling prevents overlapping requests but does not on its own recover a never-settling Supabase RPC. The main Paper component awaited optional public observer then public Arena serially **before** private owner dashboard; an optional hung read could stop personal Paper records being refreshed indefinitely. No fake balances or live orders are allowed on timeout.

| Scope | Actual changed implementation | QA status |
|---|---|---|
| Bounded abortable read (new pure domain helper) | `36221f12` `src/domain/veto-charts-paper-read-deadline.ts`: a `Promise.race` deadline, `AbortController` passed to the supported Supabase PostgREST `.abortSignal(signal)` builder, timeout rejection, and timer cleanup. Invalid timeouts rejected. Does not grant access or mutate Paper. | Exact Git blob `761ed0f046b023858fc788a9093302d5c5f91a30` copied to isolated local Node22.16/TypeScript5.8.3 harness. **5/5 executed Node tests passed** (resolved; timed out and aborted; invalid timeout; synchronous failure; late result), **standalone strict TypeScript typecheck passed**; blob SHA matched. Full app typecheck not run. |
| Main Paper private vs public source independence | `ca2e987c` launches optional observer and public Arena RPCs **concurrently** with **6.5s** separate aborted deadlines. Both degrade to explicitly unverified public source states instead of blocking personal records indefinitely. The owner-only dashboard has a **12s** aborted deadline and still requires fresh `getUser()` identity recheck, intact private envelope and nested row validation; a private timeout throws and shows unverified, **never** verified empty/P&L. | Source read-back of current PR HEAD. Real Supabase network delay/402, aborted network, owner-switch mid-timeout and Browser Fold smoke tests pending. |
| Account overview recoverability | `d44cf80b` bounds `VetoChartsPaperPulse` authenticated RPC to **12s**, keeps 60s single-flight recovery, safe generic customer errors, A/B owner and retry isolation unchanged. | Source read-back. Run with dual owner sessions and induced >12s RPC delay; no actual browser QA yet. |
| Existing executable regression suite | `b304709e` updates old observer/public source assertions for new concurrent requests and adds executable deadline fixtures in `tests/veto-charts-final-paper-embedded.test.mjs`, part of `test:charts-ux-staging`. | At commit `b304709e` **17/17 targeted exact-GitHub-source invariants** checked. Not a full CI/React PASS; the 5 local Node tests above cover only the byte-identical pure deadline helper. |

**Release verdict:** SOURCE_CHANGED / PARTIAL_UNIT_PASS / NO-GO. This code is only in the existing Draft PR #847. Required exact HEAD full TypeScript/build and suite, authenticated owner A→B browser test, optional-source network failure, cross-owner RLS, Paper ledger/market identity, 320–1440 and Samsung Fold visual QA and owner sign-off. Vercel QA and GitHub Actions startup failures do not prove functional correctness. No Render deploy, Supabase DDL or LIVE/merchant change authorized.


## PAPER-CONTROL-27 / Bounded virtual commands and explicit replay interlock · 17 Nov

**P0 objective:** Do not permit duplicate `START` (or `PAUSE`/`RESUME`) on a rapid tap or after a lost network response. A virtual action might have reached the server before its client transport timed out; an unknown outcome is **not** a verified failed execution. Preserve the existing isolated Charts Supabase, server-side RLS, old Paper worker and no real exchange orders.

| Release contract | Changes on existing PR #847 | Evidence / remaining gap |
|---|---|---|
| PAPER-CONTROL-INFLIGHT / control busy state races a rapid second click | `2e4f47a3` introduces a synchronous `controlInFlightRef` in `veto-auto-paper-live.tsx`, set immediately before owner-scoped virtual RPC and cleared in `finally`. Does not add retries or another execution path. | Exact current-source checked; **real browser double-tap with server fixture still required**. |
| PAPER-CONTROL-UNKNOWN / hanging RPC holds UI forever and can be blindly retried | `2e4f47a3` bounds the existing `veto_chart_paper_control` mutation to **15s** with supported PostgREST `abortSignal`, keeps verified owner recheck, redacts old-owner errors and labels a timeout as **unknown outcome; do not repeat START**. All control errors require another verified owner-ledger read. | No real command fired; no evidence of server acceptance/rejection. Need authenticated Paper no-charge test with an induced >15s partial network response, then ledger reconciliation. |
| PAPER-CONTROL-RACE / silent 20s poll previously cleared the timeout lock | `a5ca1506` adds `controlNeedsReviewRef`: auto polls may update history, but cannot clear unverified-control state or re-enable actions. Only `refresh(false,true)` triggered by the customer's explicit refresh and a successful verified private owner response clears it. Actual owner switch resets the old owner's latch. | `df7ecdbb`, `8a5b87bf` add/update executable regression source tests in `tests/veto-charts-final-paper-embedded.test.mjs`. Browser manual-refresh/racing auth tests remain unexecuted. |
| PAPER-AUTH-HANG / getUser can hang outside RPC timeouts | `222f5982` bounds initial and post-RPC `getUser()` identity waits in main Paper to **12s**. `c3dde8a5` bounds Pulse's first and second owner verification likewise. Auth `getUser` does not use the PostgREST abort signal; the deadline bounds UI waiting, not necessarily the SDK's underlying network request. | Both pre-/post-RPC identity checks preserved; owner A→B late-return browser verification still mandatory. |
| PAPER-ABORT-RACE / transport AbortError may obscure a timeout | `249ebdcb` changes `withPaperReadDeadline` to settle its timeout rejection **before** calling `AbortController.abort()`. `89904805` adds regression for abort-listener synchronous rejection. | Exact Git blob `383330b8f1ce8c022287f820890551b1864d4011` verified using `git hash-object` on the copied source; **6/6 Node 22.16 tests passed**, including abort race; isolated strict TypeScript 5.8.3 check passed. Not a full app build. |

**Final source review:** PR head `8a5b87bf`, **22/22** focused assertions passed. All literal Paper-source locators in the existing `tests/veto-charts-final-paper-embedded.test.mjs` were checked against current main Paper source; **0 missing**. This is source-level review, **not** a 34-test execution; only the 6 isolated deadline unit tests were executed locally.

**Gate:** SOURCE_CHANGED / PARTIAL_UNIT_PASS / NO-GO. Run exact-HEAD `npm run typecheck:charts`, `npm run test:charts-ux-staging`, and `npm run build:charts-render`; then two real Charts owners, latency >15s, double tap, explicit retry, 20s poll, verified ledger and Fold portrait/landscape screenshot. Never merge/enable real trading, merchant checkout or switch Render LABS before all acceptance gates and owner approval.


## PAPER-RENDER-28 / Validate server decision & nested journal labels · 17 Nov

**Actual defect:** The main Paper run decoder `isPaperTransportRun` validated numeric equity and nested fills/ticks but previously did **not** verify the types of `last_decision` / `last_reason` before casting untrusted JSON as a `BotRun`. A malformed JSON object or array in these React-rendered fields could crash the signed-in Paper UI. Unbounded identifiers and free-text reason labels could also create pathological layouts. This is input integrity, not a claim about strategy quality or exchange fills.

| P0 work | Exact GitHub change | Acceptance evidence |
|---|---|---|
| Paper transport rendering integrity | `32c52f70` `src/domain/veto-charts-paper-transport.ts`: accept null/absent decisions for an older pre-observation snapshot, but reject any non-string objects/arrays and oversized strings; cap run ID, symbol, strategy, risk/status, nested fill ID/reason and tick slot/decision/reason. Keep numeric/equity/fill/tick provenance and private RLS gates unchanged. | Git blob `e1fe5b3aa9d6d35acf733283e1dc9c4d889c4e7b` verified byte-exact against the local working harness via `git hash-object`. Local `tsc --noEmit --strict --target ES2022 --module ESNext --moduleResolution bundler --allowImportingTsExtensions --skipLibCheck` on the **exact Paper transport and existing V129 dock** passed, and **8/8 executed Node22.16 `--experimental-strip-types --test` tests passed** including real private/pubic filtering, malformed payloads, overlong labels and legitimate null/missing decision markers. |
| Existing UX staging regression suite | `76e09b42` adds 15 malformed field cases and real/nullable decision fixtures in existing `tests/veto-charts-final-paper-embedded.test.mjs`; the file is included in `npm run test:charts-ux-staging`. | New negative tests are committed, but the entire original staging test suite, React build, authentic two-user Supabase session and browser/Fold screenshots are **not executed**. The 8 local Node tests cover the exact domain transport + V129 dock, not the entire staging suite. |

**Release:** SOURCE_CHANGED / PARTIAL_UNIT_PASS / NO-GO. No Render Labs production deploy, migration, payment or live order activation. Next full exact-head gates remain Node staging + TypeScript Charts + Render build and two-user browser acceptance, plus visual Fold checks and owner signoff.


## PAPER-READOUT-29 / Main and overview parser parity · 17 Nov

**Issue observed in source:** `isPaperTransportRun` accepts genuine SQL JSON numeric columns as finite numeric strings and nullable/missing decision fields before the first Paper observation. The account overview subsequently ran `parsePaperDockOwnerRuns`, which previously required JS numbers and non-null decision strings. Therefore a perfectly valid authenticated Paper response could be displayed in the main terminal yet cause an unavailable ledger in the overview. This was a source-contract discrepancy, not observed live production corruption.

| P0 item | Actual implementation in Draft PR #847 | Evidence |
|---|---|---|
| PARITY-NUMERIC / valid server columns rejected by overview | `799bb86a` `src/domain/veto-charts-v129-paper-dock.ts`: after **full** `isPaperTransportRun` validation of every private record, normalize only `initial` / `equity` to finite JS numbers. Preserve original V129 generic strict numeric parser for its independent callers; still reject invalid/private-mixed envelopes, duplicate IDs, missing timestamps, malformed nested fills/ticks. | Git blob `dd38090331e260c7111a0b811853ea6e0d47dddf` exactly matches executed local TypeScript module; parser accepted `"1000.25"` / `"998.75"` but rejected `"Infinity"` / `"NaN"`. |
| PARITY-NULL / no observed decision yet must not be treated as server error or invented WAIT | Same commit allows explicit `null` in strict generic V129 reader and normalizes missing or null fields to null in verified private overview. `0ff581f8` renders the honest `—` marker for both row and recent-bot summary; no artificial WAIT, confidence or P&L. | Existing main transport permits nullable/missing text; owner-only adapter revalidates; display fallback source-read. |
| Long-lived regression | `56c3baaf` extends `tests/veto-charts-final-paper-embedded.test.mjs` for SQL decimal values, absent first decision, object-array spoofing and invalid decimals. `bab894be` extends existing standalone `tests/veto-charts-v129-paper-dock.test.mjs` for pre-observation null markers and strict rejection of malformed/missing generic values. | Local Node 22.16 with `--experimental-strip-types --test`: **16/16 actually passed** — the exact 5 project V129 tests plus 11 focused owner-readout tests; `tsc 5.8.3 --strict --noEmit --target ES2022 --module ESNext --moduleResolution bundler --allowImportingTsExtensions` passed for exact two modules. The 3 original file blob hashes match GitHub: transport `e1fe5b3aa9d6d35acf733283e1dc9c4d889c4e7b`, dock `dd38090331e260c7111a0b811853ea6e0d47dddf`, V129 tests `d6d5202271268a0b35ac0f56f328a269eb11dbcf`. **16/16** additional source-integration checks passed at PR head `bab894be`. |

**Gate remains:** SOURCE_CHANGED / ISOLATED_UNIT_PASS / FULL_PRODUCT_QA_BLOCKED / NO-GO. The *entire* `npm run test:charts-ux-staging`, Charts app typecheck, Render review build, two separate authenticated Charts accounts, live Supabase RPC normalization, Fold screenshots and full browser acceptance were **not** performed. No Render LABS production release, payment activation, real orders, Supabase migration, new architecture or worker change. Preserve production `8814d80543ef4700df2cfb4bf09b7aec2cc38141`.


## PAPER-IDENTITY-30 / Unique server Paper IDs and safe strategy-risk tokens · 17 Nov

**Problem and source:** Read-only review against the actual Charts SQL migration `supabase/migrations/20261108174000_veto_chart_forward_paper_agents.sql` (SHA `7fef37c9043c0f176510e95bb4470eafc3aaf3b0`) confirms server agent/fill IDs are UUIDs and `veto_chart_paper_ticks` has `PRIMARY KEY(run_id,slot)`. Before this change, the main Paper component checked each record's content but could accept duplicate private/public run IDs and duplicate nested fill or tick keys, while the account overview already rejected repeated owner IDs. This is an **untrusted transport/React integrity guard**, NOT a new authorization scheme or a change to the SQL ledger.

| Scope | Commit / actual code | Exact evidence |
|---|---|---|
| Server-like safe identities and nested ledger uniqueness | `a6b19a3b` / `73207704` / `1ba4cf10` in existing `src/domain/veto-charts-paper-transport.ts`. `hasUniquePaperRunIds` rejects malformed/duplicate run identifiers; an independent helper rejects duplicate nested fill `id` / tick `slot`. Names and symbols follow SQL-compatible safe token formats. Strategy/risk tokens cannot access inherited JavaScript prototype values through legacy metadata maps. Valid but unknown symbolic protocol codes remain unverified, not converted into a known strategy. No fills, outcomes, timestamps, fees or P&L calculations are created or modified. | Exact Git blob **`c5ad850400f216e86082b9b469b4aef741ed6d3e`**, verified with `git hash-object` from byte-identical local source. |
| Main Paper Bot + account parity | `8c58405c` adds duplicate-ID rejection to both private and public lists in `veto-auto-paper-live.tsx` (before render); `512814b2` shares the same uniqueness rule with existing `parseVerifiedPrivatePaperPulse` in `veto-charts-v129-paper-dock.ts` while keeping the V129 generic strict decoder and owner `getUser()` recheck. | Read back current branch source. Exact V129 blob **`2fd55090b6d539e19450a7714657bb558e1f857d`** verified by local `git hash-object`. |
| Existing staged regression and executed tests | `f69cc4ec` adds duplicate/spoofed IDs and nested tick/fill cases to `tests/veto-charts-final-paper-embedded.test.mjs`; `d6215f37` adds prototype-pollution labels and valid unknown symbolic codes. | **24/24 executed Node 22.16 tests PASS** on exact SHA-matched two domain modules, including **5 original V129 tests** and 19 isolated contract/identity fixtures. **Strict isolated `tsc 5.8.3 --noEmit --strict` PASS**. **21/21 exact-GitHub-source checks PASS** at `d6215f37`. The full original 40+ React/UX staging tests, app TypeScript build, mobile UI and authenticated backend were **not** executed. |

**Release status:** SOURCE_CHANGED / MODULE_TEST_PASS / WHOLE_APP_QA_BLOCKED / **NO-GO**. Keep Draft PR #847. Next: full `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render`, two-owner Supabase RLS and Paper lineage browser acceptance on the same exact commit, Fold 320–430px and desktop snapshots, keyboard/focus, delayed RPC and manual control outcomes. Never mistake these read-only validators for server RLS. Render LABS live commit `8814d80543ef4700df2cfb4bf09b7aec2cc38141`, live orders, merchant checkout, Supabase DDL and institutional data remain untouched.


## PAPER-BROWSER-GATE-31 / Restore current-head Playwright fixture and Fold geometry · 17 Nov

**What was actually done:** Before this task, the existing Chromium release smoke `tests/veto-charts-v109-release-browser.mjs` used an obsolete synthetic Paper RPC: it omitted the `mode:"FORWARD_PAPER"` discriminator, mixed a public bot into a private owner's `runs`, allowed a private bot into the public list, and omitted `market_price` from the modeled fill. The current fail-closed transport MUST reject these, so the older browser success assertions were testing an invalid fixture. This is a **test-harness defect**, not proof of a live customer failure.

| Acceptance contract | Existing PR #847 change | Verified now / pending |
|---|---|---|
| Current Paper RPC shapes in actual React browser | `e305baa6` updates the V109 Playwright synthetic owner run to `{mode:"FORWARD_PAPER",runs:[qaRun]}` and public Arena to `{runs:[qaPublic]}`, adds missing `market_price` to the modeled fill. No network record or production database is modified. | Contract cross-read with actual `supabase/migrations/20261108174000_veto_chart_forward_paper_agents.sql` and current pure decoder. |
| FAIL CLOSED when owner data includes public records, then recover | `a7c8c6f0` switches only the browser-intercepted private RPC to a mixed public/private result, navigates from Bots back to Overview, requires `data-v125-pulse="error"`, no private bot cards, and a safe customer error. Restores the verified fixture, clicks **Повторить проверку**, and requires owner-only cards and the deep-linked bot. | **Prepared but NOT executed in a real React/Playwright build**. No claim that owner switching or a real Supabase RLS browser test passed. |
| Real responsive overflow gate on authenticated Paper | `a8d704ff` measures the signed-in `/account/` Paper page at **320,360,375,390,430 px** within the existing V109 Chromium browser flow, tests `documentElement.scrollWidth`, body width, Paper bounding box and mobile nav. Optional screenshots are saved when `VETO_CHARTS_QA_SCREENSHOTS` is set, from synthetic fixture data only. The intentionally scrollable internal ledger table is allowed. | **Prepared but NOT executed**: exact-HEAD React bundle/dependencies and browser preview unavailable here. No actual Fold or device screenshot. This gate may reveal regressions once CI runs; do not call it PASS yet. |
| Protect fixture contract from later drift | `2e3d19ff` extends existing `tests/veto-charts-final-paper-embedded.test.mjs` with Node-source assertions for the new valid envelope, mixed-source error, recovery, the five viewport checks and optional screenshot path. The existing `scripts/charts-browser-qa-probe.mjs` already runs `tests/veto-charts-v109-release-browser.mjs` in `build:charts-render`; no second browser implementation or new service was created. | **14/14 exact GitHub source checks** on the changed browser and regression files passed at `2e3d19ff`. Existing V109 full Playwright run pending. |
| Executable pure-source fixture verification | Exact byte-identical source from PR: `src/domain/veto-charts-paper-transport.ts` Git SHA `c5ad850400f216e86082b9b469b4aef741ed6d3e`, `src/domain/veto-charts-v129-paper-dock.ts` Git SHA `2fd55090b6d539e19450a7714657bb558e1f857d`. An isolated local Node test validated the new V109 fixture against both real decoders: valid owner and public cases accepted in their separate scopes; mixed/public-only/duplicate owner/missing-mode/malformed modeled fill rejected. | **27/27 actually executed Node22.16 tests PASS** (24 previous Paper decoder/V129 checks + 3 new V109 fixture cases), `tsc --noEmit --strict` on both exact modules PASS, local `git hash-object` equals GitHub. THIS IS NOT A PLAYWRIGHT PASS. |

**External read-only browser attempt:** A live Render Labs public browser inspection was requested using the connected TinyFish service with no credentials, forms or writes. That service refused before starting because its wallet balance was insufficient; **0 browser actions** took place. Do not claim public-site geometry observed. No purchase is necessary to keep code and QA work moving.

**Gate remains DRAFT / NO-GO:** `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render` and the actual V109 Chromium fixture browser flow must run against the **same exact HEAD** with screenshots and exit logs. Authenticate two independent actual Charts QA accounts separately and verify RLS/OTP/membership before production. CI startup failures and provider build-rate limit still block certification. Render LABS live SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141`, Supabase, payment, HELIX, real trading and institutional Intelligence remain unchanged.


## PAPER-QA-32 / Fix real .mjs parser blocker and stale release assertions · 17 Nov

**P0 QA blocker discovered on current PR HEAD:** `tests/veto-charts-final-paper-embedded.test.mjs` is included directly in `npm run test:charts-ux-staging`, which itself is a mandatory step of `build:charts-render`. The file contained **two TypeScript-only local annotations** (`let completed:AbortSignal|null=null` and `let stalled:AbortSignal|null=null`) inside a JavaScript `.mjs` test. These cause a parse error before any Node tests can run. It also contained an invalid regex literal missing an escaped closing `)` in the uncertain-command test, plus two source assertions outdated after the P0 auth and no-duplicate-START fixes. These are independently demonstrated source-test failures, NOT merely provider CI quota issues.

| QA contract | Exact branch changes | Verified evidence |
|---|---|---|
| Restore JavaScript test syntax | `14a2bb5b`: fix the malformed `if(!controlNeedsReviewRef.current)setError("")` assertion regex. Align expected `activeRequest=null` for pulse auth and `controlNeedsReviewRef.current=true` for ambiguous control errors. `77b546a1`: remove both TypeScript annotations from the `.mjs` file; no production app changes. | Source fetched from the *exact updated commit*, and all **37 Paper `test(...)` blocks** were syntactically parsed in a V8 async-function preflight after transforming only static `import` statements and `import.meta` (necessary because this checker is not Node ESM). The current V109 Playwright test script passed the same parser. **This is not a complete `node --check` or Node test-suite execution**. |
| Correct existing Paper source contracts | Dynamic inspection of `tests/veto-charts-final-paper-embedded.test.mjs` compared all directly resolvable `assert.match` / `assert.doesNotMatch` expectations with **11 real GitHub source files** at HEAD, including Account, Pulse, Paper React, embedded CSS, mobile CSS and V109 Playwright fixture. | **247/247 exact-source regex assertions matched** across 29 tests, **0 failures** in this targeted source-contract inspection. Does not execute React, real authentication or backend SQL. |
| Pure Paper contract regression | Local existing project V129 test + isolated owner/identity/browser-fixture contract suites used the SHA-matched current `src/domain/veto-charts-paper-transport.ts` (`c5ad850400f216e86082b9b469b4aef741ed6d3e`) and `src/domain/veto-charts-v129-paper-dock.ts` (`2fd55090b6d539e19450a7714657bb558e1f857d`). | **27/27 actually executed Node v22.16 tests PASSED** (duration ~0.48 seconds). Includes legitimate and mixed account/public fixtures, duplicate IDs, missing decision, risk label, stale heartbeat, modeled fills. Local modules' `git hash-object` output matches exact GitHub blobs. No claim about full JSX build. |
| Remaining browser gate | The existing V109 Playwright fixture now expresses the current fail-closed private/public RPC, mixed-owner rejection, manual retry and Fold geometry at 320/360/375/390/430px. | **Browser NOT RUN** on PR; private repository cannot be cloned in current terminal (GitHub DNS), GH Actions jobs fail to start, Vercel isolated preview reports build-rate-limit, and connected external browser rejected launch before any action due wallet. No screenshots or viewport PASS. |

**Release verdict:** QA_TEST_SOURCE_REPAIRED / ISOLATED_NODE_PASS / EXACT_HEAD_FULL_QA_NOT_RUN / **NO-GO**. Keep PR #847 Draft. Before merge, run the actual `node --check tests/veto-charts-final-paper-embedded.test.mjs`, `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render` and V109 browser checks with screenshot evidence on *one exact SHA*. Two verified Charts Supabase owner accounts + RLS verification, signout/owner transition and Fold physical browser checks remain mandatory. No Render LABS deploy, Supabase migration, trading execution, merchant activation or credential changes.


## PAPER-QA-33 / Synchronous replay guard and staging-wide syntax audit · 17 Nov

**P0 race closed:** An ambiguous `START/PAUSE/RESUME` can settle and clear `controlInFlightRef` before React commits `readUnavailable=true`. The user may tap again against the previous render. `8aba677a` in `src/components/charts/veto-auto-paper-live.tsx` checks **`readUnavailable||controlNeedsReviewRef.current`** directly before any virtual control RPC; the ref latches synchronously on uncertain responses and stays latched through silent polls until a successful explicit verified ledger refresh. No automatic retry, exchange order or production deployment.

**Executable regression:** `a2eaacd1` updates the old guard assertions; `a16f1809` adds one test to the existing `tests/veto-charts-final-paper-embedded.test.mjs`, extracting and **executing the actual JavaScript pre-RPC guard** under Node's `new Function` (only trusted local code), testing (1) stale React state but latched uncertain command, (2) unverified read state, (3) both trusted and reviewed. The same exact GitHub source guard was independently executed in V8 **3/3 behaviors passed**. This narrowly tests the synchronous guard; it is *not* an actual RPC, owner/browser or end-to-end QA run.

**Staging-wide preflight:** All **18/18 `.mjs` files** explicitly listed by `test:charts-ux-staging` were checked with a V8 syntax preflight after removing only static imports and substituting `import.meta` (not a native Node `--check`). Direct regex assertion evaluation against fetched current source returned **247/247** passing for Paper and **346** passing across other focused Evidence, Member, Eye, mobile, integration and release files; parser skipped checks with dynamically computed operands. Those checks do not prove 18 complete test files executed. Current Paper file includes **38 test blocks**, full source grammar preflight PASS. Previous **27/27 Node** pure-module fixtures were recorded on matching unchanged transport/dock SHA, but the full staging suite and Playwright still have **no exact-head run**.

**Release gate unchanged: DRAFT / NO-GO.** Run `npm run test:charts-ux-staging`, `npm run typecheck:charts`, `npm run build:charts-render`, `npm run test:charts-v109-release-browser` (or its direct Node script path) against the exact PR SHA; then authenticated two-owner RLS and Fold viewport screenshot checks. GitHub Actions has startup failure and Vercel isolated QA has build rate limit. Do not merge/deploy Render LABS, activate real trading/checkout, modify Supabase or touch institutional Intelligence without owner approval.


## PAPER-COMMAND-34 / Owner preflight and receipt-to-ledger reconciliation · 17 Nov

**Discovered P0 ambiguity:** The virtual `veto_chart_paper_control` RPC could return success while the immediately following private `veto_chart_paper_dashboard` refresh failed or was superseded. Previously the refresh caught its own failure and returned `void`; the command handler exited without latching the uncertain action. A button might be available again before the next React state commit. A second auth race allowed the previous owner's still-rendered control button to send a mutation before checking `getUser()` on the *current* session. These are verified source-control-flow issues, not evidence of an actual cross-owner production mutation.

| Release contract | Current Draft PR implementation | Evidence |
|---|---|---|
| CONTROL-PRIVATE-RECEIPT / never treat mutation HTTP success as proof of owner ledger | `1ba16053`: `refresh()` now returns the **validated, owner-rechecked private runs array** only on successful private ledger verification, never from the public Arena/observer. Virtual `START/PAUSE/RESUME` locks `controlNeedsReviewRef` before sending, matches the returned RPC receipt and expected status against the freshly verified row, and clears that synchronous latch **only after confirmation**. A missing, stale, malformed, or owner-mismatched row preserves unknown-outcome warning and blocks replay. | New pure `src/domain/veto-charts-paper-control-confirmation.ts` created at `d95b6501`, used by React in `a4c106b7`. Its Git blob **`52ab116ee1920faa331617df2297db85d36b7d1c`** matches byte-for-byte the executed local module. `tsc 5.8.3 --strict --noEmit` passed for exact module; **13/13 executable Node22.16 tests PASSED** for START, PAUSE, RESUME, invalid mode, stale/missing/duplicate owner record, public observer, wrong owner and wrong requested ID. These are isolated unit tests, not React/SQL integration. |
| CONTROL-OWNER-PREFLIGHT / do not issue A's control with newly authenticated B session | `4cbd615e` adds immediate former-owner ref check and `getUser()` bounded to 12s **before** the virtual mutation; mismatch clears the old private ledger/selection and explicitly reports **no command was sent**. Separately tracks `mutationSent`: a preflight timeout is not misrepresented as an ambiguous submitted command. Post-RPC `getUser()` verification remains and a changed owner is fail-closed. | Read-back current React source (Git blob `7320b188a81caf2bc42da9b74f18121dfd16d7eb`) confirms preflight precedes `supabase.rpc("veto_chart_paper_control")`; the post-RPC response does not select/unlock until new private dashboard confirmation. No real auth session was used. |
| Executable regression in mandatory staging suite | `a353f711` extends `tests/veto-charts-final-paper-embedded.test.mjs` to import and exercise the real pure confirmation module plus source contracts for safe lock/unlock. `e320d116` adds the preflight ordering and no-command-sent contract and updates the old catch assertion for `mutationSent`. | Exact current `.mjs` source parsed by V8 async-function preflight; **230/230** direct Paper/Pulse/control/refresh/helper source regex assertions matched current GitHub source, plus **14/14** focused source checks, **0 failures**. This is **NOT** a native `node --check` or full `npm run test:charts-ux-staging`; the 13 Node tests above were executed against the pure helper only. |

**Forward-only/owner isolation preserved:** no new worker, server RPC, Supabase migration, client trading API, market backfill, pricing change, checkout, live orders or production deploy. A valid command response with no fresh private ledger confirmation must remain **UNKNOWN**, and an old-owner render cannot submit before the new session is checked.

**Release gate: NO-GO.** Browser verification with two real Charts QA owners, induced long RPC failures, duplicate taps, A→B session change, manual ledger retry, and private RLS, along with full exact-HEAD Node staging, Charts typecheck, React build and Fold/desktop screenshots remain unexecuted. Render LABS production remains on pinned base SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141`.


## PAPER-REVIEW-35 / Concurrent manual reconciliation and fail-closed read errors · 17 Nov

**P0 race from source review:** `refresh(false,true)` previously cleared `controlNeedsReviewRef` after a successful authenticated private read even if the review began **before or during** a virtual `START/PAUSE/RESUME`. If the command then timed out, a late read could clear the uncertain-outcome interlock after the command's own `finally` released `controlInFlightRef`. Separately, the read failure handler only set React `readUnavailable`, leaving the synchronous ref unlocked until the next React state commit. These are demonstrated potential ordering bugs; actual production impact has not been observed.

| P0 contract | Exact implementation | Evidence |
|---|---|---|
| Review must start after mutation, not during or before | `ecfdc3dd` first restricted manual unlock to verified private ledger plus no command in flight; `918826b1` introduces monotonically incrementing `controlReviewEpochRef`. The refresh snapshots `reviewEligibleAtStart` and `reviewEpochAtStart`; it only releases if verified owner runs were fetched, no command is active and the epoch has not changed. Mutation dispatch and an auth revoke advance the epoch. A public/anonymous read or earlier manual request cannot acknowledge an uncertain command. | Source file at SHA `ed8d8c59aec2900d74f0734b632b234b14032b45`. `b2ad8a62` embeds an **actual JS extraction/execution** of the live release gate in existing Paper staging tests. **6/6 executed source-guard scenarios PASS** in an independent V8 check: silent/overlap read, guest/missing ledger, command in progress, pre-command epoch, owner-verified empty and nonempty ledger. |
| Read failures must block commands synchronously | `ecfdc3dd` sets `controlNeedsReviewRef.current=true` synchronously in the active `refresh()` catch before `setReadUnavailable(true)`; revoked/stale request generations are excluded. `918826b1` also latches a failed pre-mutation auth read; this is not labeled as a sent command. | `9122973a` appends a real executable fragment test for the read-error branch. **2/2 executed source-guard scenarios PASS**: active read error latches; stale generation cannot change a newer owner's state. |
| Existing mandatory staged test contracts updated | `b2ad8a62` replaces obsolete `if(manualReview)` assertions and updates session-revoke assertion for the epoch. The current mandatory `tests/veto-charts-final-paper-embedded.test.mjs` has **43 test blocks**, not all executed in this environment. | Exact head `.mjs` code passed V8 async parser preflight after ESM import substitution; **250/250 directly resolvable source-regex assertions PASS** against 12 current GitHub files. Additional dynamic callbacks and the complete staging suite remain unexecuted. |

**Trust limitation, not a claim of idempotency:** a manual private snapshot cannot mathematically prove an in-flight server START has not committed after the snapshot. Server-side owner-scoped idempotency tokens / durable mutation receipts are still recommended before claiming exactly-once virtual START. No new migration, duplicate replay, hidden app, or real-money order was introduced here; current client best-effort blocks accidental replay through immediate/overlapping input. 

**Release status:** DRAFT / SOURCE-REVIEW-GUARD-PASS / FULL-NODE-REACT-BROWSER-QA-NOT-RUN / **NO-GO**. Required exact-head full staging `npm run test:charts-ux-staging`, `npm run typecheck:charts`, Render review build, real two-user Supabase browser RLS, Fold width/screenshot and mutation-outcome timeout tests remain pending. Render Labs live base SHA `8814d80543ef4700df2cfb4bf09b7aec2cc38141` unchanged. No checkout, payment, database migration or live order activation.
