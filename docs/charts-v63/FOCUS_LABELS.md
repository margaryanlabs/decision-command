# VETO Charts V63 — Focus & Collision-Safe Labels

## Scope

Stacked on V62, review-only. No production merge, order execution, Sentinel activation or new market forecast.

This release answers the mobile video review where S/R, Fibonacci and conditional scenario price badges crowded the same right plot edge, making the labels difficult to read.

### Actual source changes

1. Added `layoutChartScenarioOverlayLabels`, a deterministic screen-only collision allocator. It takes the existing V13 conditional badges plus already allocated V58 S/R, Fibonacci, last-closed-price reservation and structure rectangles. Priority: selected conditional scenario, then vertical position and stable id. It tries nearby screen coordinates (bounded 72px) and withholds a label if the area is exhausted. The observed trigger line and value remain unchanged, and Market Map/Scenario Focus still expose the original evidence.
2. Connected the allocator to the existing SVG chart before rendering the conditional label's interactive rectangle. Visible/withheld states are testable through `data-v63-scenario-badge`. No extra mobile toolbar rows or reset of Clean/Smart/Pro.
3. Improved the opt-in Guide: a stepwise "read VETO" explanation, distinct meanings of manual drawing A/B and CANDLE A:B, and a cautious BOS vs SHIFT? explanation.
4. Improved Market Map copy for unconfirmed shifts and the VETO LENS header for structure events. Structural selections now read "Why this event?" instead of incorrectly "Why this level?".
5. Clarified the empty user-drawings message without creating fake drawings.

### Evidence integrity

- Source OHLCV is read-only, and a source object can still be inspected at the unchanged confirmation timestamp.
- Conditional scenario badges **are not trade entries**. A withheld label does not mean a withheld underlying scenario; source-backed conditions remain in the existing Market Map/Scenario Focus.
- No predicted price, BUY/SELL, probability, order, PnL, target, or execution was introduced.
- Replay and previous X-Ray / V62 Effort × Range are unchanged.

### QA added

- `npm run test:charts-focus-v63`: unit tests for overlap avoidance, deterministic priority, zero space, bounds, chart contract.
- `npm run test:charts-focus-browser-v63`: recorded-provider 390px + 1440px Chromium suite. It checks actual DOM rectangles, preserved source price line and candle geometry, opt-in explanation copy, first-fold bound, no horizontal overflow, no runtime errors.
- Both scripts added to `build:charts-render` and `qa:charts:production`.

### Acceptance before merging

1. Run both V63 suites and the existing V46–V62 regression gates on the exact branch SHA.
2. Confirm that at least one scenario badge is rendered in the captured fixture; if the captured market window has no sourced candidate, rely on domain test plus a separate *real sourced* review, not a fabricated scenario.
3. Review manual Samsung Android touch interactions: Pro mode, price rail at narrow screen widths, tool menus, 5m/4h changes, A/B, selected structure, close-price badge, scenario Focus, pan and pinch. Confirm no jump in SVG coordinates.
4. Obtain a source-pinned static Render preview after green gates. Do not claim V63 live, deployed or fully verified solely from this PR.
5. Merge only after product owner accepts mobile UX. Production activation is outside the V63 change set.

### Known remaining UX work

V63 resolves the overlapping *conditional vs evidence* right rail; it does **not** rebuild the nav architecture, expand chart viewport height, eliminate all large scrollable sheets, introduce a conversational AI UX, implement persistence for Market Memory, or finish all video-review findings. Those are separate constrained tasks to avoid regressions in a source-sensitive chart system.
