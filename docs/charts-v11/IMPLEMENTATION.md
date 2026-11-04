# VETO Charts V11 — first institutional workspace increment

Continues canonical PR #704 and its existing VetoChartsExperience. No new product,
parallel HTML demo, renderer migration, new registry, backend, trading algorithm,
production deployment or main update. PR #703 remains untouched.

## What changed

- Compact 58px desktop command bar and 72px market row; operational text raised
  from the previous 7–9px range. Existing Inter/system font and monospace fallbacks,
  tabular prices, VETO mark/coral and separate market-side colors remain.
- Desktop Inspector can collapse independently of chart focus. Reopening restores
  the same tab/object; its React subtree stays mounted so local Watch observation
  is not interrupted. Closing returns keyboard focus to the command control.
- Chart selection synchronizes desktop Evidence immediately. Mobile selection
  first opens the existing inline explanation, preserving chart visibility.
- A grounded **Why this line?** entry uses an eligible enabled canonical object
  ID. No source, Clean mode, selected user drawing or historical panned viewport
  creates an artificial discovery target. It preserves viewport on activation.
- Passport confirmation time and source are immediately visible. Anchors, method,
  raw ID, invalidation, formation Replay and contextual Ask VETO remain the same
  canonical workflow. Changing object/tab resets only Inspector scroll.
- Mobile Inspector is a bottom sheet anchored above the safe-area dock. It traps
  keyboard focus, locks background scroll, supports Escape and restores focus.
  Composer-focused close preserves the press target across keyboard inset changes.
- Shared motion durations cover hover, selection, Inspector, evidence and sheet.
  Evidence anchors reveal once with opacity; no line-coordinate transforms,
  perpetual pulse or new chart animation. Reduced motion disables effects.
- Default OHLCV label clears after pointer leave; values still follow the last
  visible closed bar. Chart footer exposes its UTC candle time on mobile too.
- Existing A/B drawing editor synchronizes with Undo before paint. Contradictory
  closed OHLCV versions are rejected before malformed-price filtering, including
  either input ordering. Original stores and USER/automatic separation remain.
- Repaired strict TS4111 access in the assistant/Memory validators, missing Watch
  test import, formatting-sensitive contracts and obsolete browser expectations.
  Domain calculation rules, source IDs, temporal provenance and no-LLM boundary
  remain intact. Scoped modules are formatted to satisfy the actual ESLint config.

## Files

| Files | Purpose |
| --- | --- |
| src/components/charts/veto-charts-experience.tsx | Command control, context, discovery entry, selection, editor synchronization |
| src/components/charts/veto-charts-context-panel.tsx | Passport, bottom sheet, keyboard/focus/scroll behavior |
| src/components/charts/veto-charts-canvas.tsx | Hover label, candle timestamp, semantic negative color, stable coordinate callback, anchor reveal |
| src/components/charts/veto-charts-v10.css | Existing route-local visual system extended to V11; legacy class/storage names retained |
| src/domain/auto-chart-analysis.ts | Fail-closed contradictory raw closed-bar handling |
| src/domain/chart-analyst-tools.ts, chart-memory.ts | Strict index-signature access and scoped formatting |
| tests/auto-chart-analysis.test.mjs, veto-charts-v10.test.mjs, veto-charts-scenario-watch.test.mjs | Source integrity regression and missing test import |
| tests/veto-charts-preview-contract.test.mjs | Whitespace-tolerant existing memoization contract |
| tests/veto-charts-browser.mjs | Current labels, source status, hydrated Memory reload, optional QA artifact directory |
| tests/veto-charts-review-browser.mjs | System Chromium executable support, matching the Nitro suite |
| tests/veto-charts-v11-browser.mjs, package.json | Five-width V11 interaction, modal, viewport, localization and reduced-motion coverage |
| docs/charts-v11/ | Baseline, validation, screenshots and current regression evidence |

## Boundaries and next work

Phase 0 and the first Phase 1 implementation are delivered. Existing capabilities
from Phases 2–5 were regression-tested; those phases are **not declared complete**.

1. Extend density policy by measured plot area, with selected-object precedence;
   finish Forensic trend/swing label collision coverage and price-axis interaction.
2. Expand scenario presentation with explicit supporting/opposing evidence and
   observed status; retain conditional boundaries and causal provenance.
3. Finish temporal confirmation markers and broader context-aware assistant
   question coverage without pretending that an LLM is connected.
4. Profile on physical Android/Telegram WebView and test actual system keyboard,
   screen reader, touch capture and frame times. No physical-device claim is made.
5. Resolve Render private-repository access and validate the actual interactive
   service URL. A screenshot site from another repository is not this preview.

No FVG, order blocks, invented probabilities/targets, fabricated realtime quote,
server push, stored historical forecast or verified strategy outcome is introduced.
