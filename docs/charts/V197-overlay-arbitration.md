# VETO Charts V197 — Mobile overlay arbitration / release-gated

Date: 2026-11-15.

**Stacked branch:** V197 is based on V196 head `fe0023de44e30f53457a514df899b37d0c821526`, not directly on the integration branch. Create a Draft PR whose base is `feat/veto-charts-v196-decision-proof-readout-20261115`. Review and merge V196 first, and retarget V197 afterward only with current HEAD validation.

## Actual bug traced in code

The V137 Decision HUD and V17 VETO Lens are separate components that previously maintained independent open state. On Android, both render fixed bottom evidence sheets; the V10 inspector has a third independent bottom sheet. Opening a second can stack a sheet over the first, obscure candles and leave multiple close targets. Additionally, the compact left and right triggers could expand past the center on narrow screens.

## What V197 changes

1. Pure `v197DismissDecisionHud` reports conflicting Lens / inspector / Paper / More / command palette / chart focus states. The function performs no trade or data action.
2. Existing native V137 `<details>` retires its open surface when a competing surface opens, without changing selected scenarios, risk budget inputs, chart viewport, market source or OHLCV.
3. `onToggle` informs the chart only about its own detail state. Nested Risk Budget detail toggles are ignored via target equality.
4. Opening the Decision HUD closes VETO Lens, inspector and More. Opening Lens closes inspector/More and retires Decision HUD through the parent occupancy state.
5. Lens Escape and its close button return keyboard focus to its own trigger; entering chart focus closes Lens.
6. Independent half-width trigger slots on mobile (including small phones); each trigger has a minimum 42px vertical touch target.
7. Scrollable Lens sheet respects bottom navigation safe area. The prior evidence/passport content and user-activated expansion remain available.
8. No new page, fake chart annotations, invented signals, new trading permissions or duplicate independent side panels.

## Safety / parallel development

- This is UI arbitration only. It **does not** modify Paper fills, fees, P&L, bot engine, HELIX, Binance/Bybit/OKX testnet or production order execution.
- No Supabase or Render settings, no DNS change, no payment activation, no real-money trading.
- V194 PR #831 and V195 PR #832 remain independent of the V196→V197 overlay stack; coordinate all diffs with Release Manager.
- Never force-push another branch or use V197 to overwrite new HUD changes.

## Validation

Local Node v22 `node --experimental-strip-types --test` on exact copied pure policy source: **3/3 PASS**. Git SHA1 blob equals GitHub `6bc378e46aa31f979ecd9b4ba54a2ee01f6d2305`.
Remote GitHub source checks: **20/20 PASS** for imports, state wiring, close handling, responsive constraints and CSS balance.

The repository integration test was added at `tests/veto-charts-v197-overlay-arbitration.test.mjs` but is **NOT YET EXECUTED** in a full checkout. No full typecheck, Vite build or real Android browser screenshot has passed.

### Required QA for eventual merge

- Typecheck, build, all V196 + V197 tests, chart interactions and account tests on the final integration SHA.
- Mobile Chromium at 320, 360, 390 and 430px, Fold closed/open, landscape and 200% zoom.
- Open Lens → open Decision; open Decision → open Lens; open inspector while either open; use menu, Paper and command palette; enter Focus; press Escape; verify close-button and keyboard focus.
- Re-check VETO Lens evidence passport, in-place scenario selection, optional Risk Budget details and Paper Review linking.
- Verify no simultaneous competing sheets, no clipped bottom CTA, no chart pan/touch regressions and no leaked/hidden focus.
- Test dark and light themes, source outage, replay and no-data cases.
- Confirm relative stacking and screen-reader semantics on real device, not only CSS source.

## Release gate / rollback

**Draft / NO DEPLOY.** Merge only after V196 is reviewed and project CI/typecheck/browser tests pass. Rollback by reverting V197 commits. Do not reset/rewrite shared integration branches.
