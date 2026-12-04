# VETO Charts V201 — Mode picker + Lens/Timeline overlay gate (DRAFT / NO DEPLOY)

Date: 2026-11-15. This is an isolated continuation branch based on V200 head `796b4889dcef7204f7ed657998a8542cf4c56147`.

## Verified root cause

V197/198 arbitrated Lens, Decision HUD, inspector and the chart **More** menu, but the Clean/Smart/Pro **Mode** picker still held private `useState` and did not notify the workspace. It could display a fixed bottom picker at the same time as Lens, Decision HUD, or Time Machine. This broke the intended one-active-sheet mobile behavior.

## Implemented

- V18 mode picker takes optional controlled `modeMenuOpen:boolean` and `onModeMenuOpenChange(open:boolean)`. In the Charts workspace both are passed, so V197 Decision HUD's occupancy can treat an open mode picker as a conflicting surface.
- The component retains standalone `useState` fallback when not embedded in the controlled workspace. No legacy consumers lose their Mode button.
- The picker uses a **boolean**, never a React functional updater into the external callback (V200 safety pattern). Escape closes the picker and returns keyboard focus to Mode trigger; click-away retains its original behavior.
- Opening Mode closes chart More, Lens, inspector, global More and Time Machine. Opening chart More closes Mode. Opening Decision HUD closes both chart menus. Opening Lens retires Mode/More/Time Machine in the same event.
- Time Machine from any route (toolbar, tab, palette, replay) retires Lens on <=700px phones. Opening Lens while history is open switches to Lens instead.
- Existing chart viewport, closed candles, Paper ledger, market source, risk decisions and saved drawings are untouched. No trading or exchange actions were introduced.
- Kept V197's existing Lens close order and V198's pre-existing dismissal condition so older regression tests keep their safety assertions.

## Integrated release test hook

New `npm run test:charts-ux-staging` runs all **8** V194, V195, V196, V197, V198, V199, V200 and V201 Node test files. The standard `npm run build` now calls it immediately after `npm run typecheck` in `prebuild`, so this release path cannot silently omit the accumulated UI regression suites.

**Important:** The separate `build:charts-server-v124` script belongs to a different SSR stream and is intentionally unchanged; its release manager must explicitly run `npm run test:charts-ux-staging` until coordinated integration.

## QA evidence and limitations

- Exact V197 overlay helper Git blob `6bc378e46aa31f979ecd9b4ba54a2ee01f6d2305`: Node v22 isolated runtime tests **3/3 PASS**.
- Isolated `tsc --strict --noEmit` of controlled boolean callback vs local React-state fallback: **PASS**. These are isolated tests, not the full Charts app compiler.
- Fresh V201 GitHub source preflight: **26/26 checks PASS**, including native popup closure, original V197/V198 test contract, 8 regression script paths and V200 UTC guard.
- New repository test: `tests/veto-charts-v201-overlay-mode.test.mjs` — **not yet run in a complete checkout**.
- Full `npm run typecheck:charts`, full 8-file suite, Vite build and browser viewport/device QA **NOT verified**. Existing GitHub Actions startup failure and Vercel rate limit remain blockers; do not claim green pipeline.

## Required manual QA before any merge

1. Use exact V201 commit SHA and run full npm install, `npm run typecheck`, `npm run typecheck:charts`, `npm run test:charts-ux-staging`, and `npm run build`.
2. On 320/360/390/430/700/701px, Galaxy Fold folded/unfolded, dark/light and landscape, alternate Mode→Lens→Decision→Mode→chart More→Time Machine and verify one surface at a time.
3. Test Escape focus return, pointer-outside click, selecting Clean/Smart/Pro, keyboard Tab and screen-reader expanded state.
4. Verify V195 data/missing-source labels, V200 malformed UTC, Paper six-cell receipts, historical replay, chart panning/zooming and no trade authority claims.
5. Compare current PR #831–#837 with fresh shared integration HEAD and resolve parallel HELIX/exchange streams separately. **Do not merge automatically.**

No production, DNS, Render, Supabase, payments, exchange credentials, Helix Bot, real trading or institutional database changes.

Rollback: revert V201 branch commits and restore original V200 source while keeping prior V194–V200 revisions.