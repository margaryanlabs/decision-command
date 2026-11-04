# V11 validation — 2026-11-04

Runtime/style/test source verified at **`a453ac8623f714160d5f4dd99fff8bde92fbaaf7`**
on canonical PR #704. Subsequent report/screenshot commit changes documentation
only. These are fresh local results, not the historic V10 67/18 report.

## Executed gates

| Command / target | Result |
| --- | --- |
| npm run test:auto-charts | **125/125 PASS** |
| npm run typecheck:charts | **PASS**, strict settings retained |
| Scoped ESLint with repository config | **PASS, zero errors/warnings** |
| npm run test:charts-review-browser | **11/11 PASS**, actual built React review |
| npm run test:charts-v11-browser | **5/5 widths PASS**, 360/390/768/1440/1920 |
| npm run test:charts-browser | **38/38 PASS**, actual production React/Nitro build; no browser runtime errors |
| npm run build:charts-review | **PASS** |
| npm run build:charts-render | **PASS**, exact product component and Render publish artifact |
| Production Vite + SSR/Nitro bundling | **PASS**, standalone run and full npm build |
| npm run build, including full application prebuild gate | **PASS** |
| git diff --check | **PASS** |

The old repository-wide auth typecheck blocker was **not reproduced**. The normal
route-generation prebuild ran successfully before the global typecheck and full
suite. Generated route-tree/frontier route edits were restored afterward; no
unrelated generated or Research/auth source changes are included in this PR.

Scoped lint command:

```bash
npx eslint src/components/charts/veto-charts-experience.tsx \
  src/components/charts/veto-charts-canvas.tsx \
  src/components/charts/veto-charts-context-panel.tsx \
  src/domain/auto-chart-analysis.ts \
  src/domain/chart-analyst-tools.ts src/domain/chart-memory.ts
```

Browser: **Chromium 155.0.8059.79**, Playwright, Linux. The environment has system
Chromium, selected with `VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium`. No certificate
verification bypass was used. Browser QA requests use the committed real
Hyperliquid BTC/4H capture and its pinned capture clock, explicitly attributed in
the test harness. This is reproducible QA, **not current market prices** and not a
product fallback. Unsupported assets in that captured test return a source error.

Reproduction after installing dependencies:

```bash
npm run build
npm run build:charts-render
VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:charts-review-browser
VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:charts-v11-browser
VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium \
  VETO_CHARTS_QA_OUTPUT=docs/charts-v11/regression npm run test:charts-browser
```

## Browser coverage

The [38-result record](regression/browser-results.json) covers closed-source
readiness, crosshair exit/RAF, finite geometry, Ctrl-wheel anchor retention,
manual creation/edit/delete/Undo/Redo, Fibonacci, exact A/B/canonical citations,
conditional scenarios/local Watch, BTC → unavailable ETH → BTC, Replay entry/exit,
BOS before/confirmation, frozen reconstruction, source correction at unchanged
timestamp, hindsight comparison, exports, all five widths, Android-style CDP
pinch/pan/midpoint/remaining-finger behavior, mobile inline selection and composer
close, stale/insufficient/error states, corrupt/schema-invalid/duplicate local
archives, raw recovery downloads, aged-out drawings and Memory save/reload.

The V11 suite additionally checks Inspector width/collapse, unchanged viewport
through Inspector, discovery and locale changes, canonical discovery/Passport ID
identity, anchor reveal with reduced motion, bottom-sheet/dock geometry, modal
focus containment, background scroll lock, Escape and composer-focused close.

Two obsolete assertions in the old Nitro harness were updated: source readiness
now waits on the complete status container, and the retrospective table really
has 11 rows (already asserted), not the stale summary expectation of nine.
Memory reload now waits for hydrated market readiness before clicking a workspace.
Actual storage, temporal and numeric assertions remain enabled.

## Responsive visual review

Every before/after image was opened and inspected. Prices below are from the
attributed QA capture. The same default viewport counts are retained.

| Width | Chart top before → after | Final chart height | Images |
| --- | --- | --- | --- |
| 360 | 312.75 → 310.25px | 440px | [before](screenshots/before-360.png) / [after](screenshots/after-360.png) |
| 390 | 312.75 → 310.25px | 440px | [before](screenshots/before-390.png) / [after](screenshots/after-390.png) |
| 768 | 271.75 → 267.25px | 480px | [before](screenshots/before-768.png) / [after](screenshots/after-768.png) |
| 1440 | 321 → 269px | 535.6px | [before](screenshots/before-1440.png) / [after](screenshots/after-1440.png) |
| 1920 | 321 → 269px | 650px | [before](screenshots/before-1920.png) / [after](screenshots/after-1920.png) |

No document overflow or price/metadata bounds violations. Native chart width,
price-axis gutter and drawing controls remain intact. Desktop selection and the
mobile sheet: [1440px Passport](screenshots/evidence-1440.png),
[390px Passport](screenshots/evidence-390.png).

## Expert quality assessment, not product metrics

| Criterion | /10 | Evidence / remaining limitation |
| --- | --- | --- |
| Visual hierarchy | 8 | Chart starts 52px earlier on desktop; no hero; selection brief still consumes lower vertical space |
| Chart readability | 8 | Preserved candle geometry, brighter axes, bounded Intelligence and existing collision layout; manual price-axis zoom remains Phase 2 |
| Brand identity | 9 | Original mark, restrained coral actions, distinct semantic market colors |
| Interaction quality | 8 | Canonical selection, viewport preservation, atomic Undo and keyboard/touch regressions pass; real device still required |
| Evidence discoverability | 8 | Grounded discovery action and visible confirmation/source; full methodology remains under disclosure |
| Information density | 7 | Default four-object policy is sound; Forensic trend/swing labels still need broader area-aware collision control |
| Motion restraint | 9 | Once-only opacity reveal, no perpetual effects; reduced motion verified |
| Mobile usability | 8 | Native chart and safe-area bottom sheet; compact timeframe controls and actual virtual keyboard need physical-device review |
| Accessibility | 7 | Modal focus, Escape, restoration and contrast improved; full candle-series screen-reader/table alternative remains absent |
| Performance | 7 | Memoized candle/volume geometry and RAF verified; overlay layout still recomputes during hover and no physical frame-time profile exists |

Major defects found in this pass were corrected: false source readiness after a
malformed contradictory version, stale Undo form values, crosshair label reset,
keyboard-induced close-target movement and low-contrast price-axis metadata.
The remaining lower-scored limitations are explicit next-phase work, not a claim
that the complete V11 acceptance criteria have been fulfilled.

## Infrastructure and unverified paths

- Latest checked GitHub Actions run for source HEAD: `41768898360`,
  `startup_failure`; GitHub created no test jobs. Local green gates above are
  independent evidence. No root cause such as billing is inferred.
- An **unintercepted** browser attempt to fetch real Hyperliquid on 2026-11-04
  03:33 UTC failed with `net::ERR_CERT_AUTHORITY_INVALID` through the environment
  proxy. Product correctly showed SOURCE ERROR / no price / no chart. See
  [actual unavailable state](screenshots/source-unavailable-1440.png). TLS checks
  were not disabled and no fixture was substituted into that live attempt.
- Render creation was retried after the validated source was pushed, and failed
  at repository access, before any build. [Preview status and required access](RENDER-PREVIEW.md).
- Physical Android, Telegram WebView, actual system keyboard/safe areas, screen
  reader and an authenticated `/charts` session remain unverified. Browser
  emulation does not replace those checks; no auth bypass was introduced.
- No production deploy, main update, PR merge, sibling #703 modification,
  database/secret/infrastructure reconfiguration or external trading action.
