# VETO Charts V11 — Institutional Intelligence Terminal

This is an additive continuation of canonical #704 in `feature/veto-charts-v11`, not a replacement HTML product. The parent already carried V12/V13 fixes; all remain in this delivery. `/charts` and `/veto-charts` still mount the same real React component. No production merge/deploy or database mutation has been made.

## Delivered behavior

- **One chart, three modes.** Chart/Clean, Intelligence and Scenario Lab share market, timeframe, viewport, drawings, selection and causal Replay. Forensic density is retained under Layers. Radar, Memory and Research move into a contextual research menu; shell navigation is unchanged.
- **Institutional Noir.** Route-scoped navy/blue tokens, semantic teal/rose market colors, tabular numeric typography, consistent focus/pressed/disabled states and reduced-motion support. Blue denotes navigation and hypothetical boundaries. Existing market evidence geometry is preserved.
- **Mobile composition.** Compact command/market controls, full-width mode strip, accessible Ask icon and existing chart gestures. The new 320px test caught header overflow that expanded the mobile layout viewport and put the dock outside the visible screen. The mobile header now fits its actual requested width.
- **Explainability retained.** Canonical registry IDs, selectable lines, exact A/B anchors, Passport, source/confirmation/method/limitations, causal formation Replay and a viewport-preserving inline explanation remain available.
- **Three sourced research contracts.** `chart-scenario-research.ts` adapts the existing conditional engine to bullish, bearish and neutral research cards. Neutral is available only when confirmed support/resistance surround the observed close. Cards expose activation/invalidation, expected structure to evaluate, 12-bar review horizon, exact evidence links, risk factors, method version and explicit unavailable performance/calibration.
- **Causal scenario boundary.** The existing engine now independently rejects foreign market/timeframe entries, candidate/broken objects, nonfinite prices, future anchor confirmations and absent candle references before constructing either trigger or opposite invalidation. No guessed opposite boundary is inserted.
- **Future Scenario Canvas.** Retains already-working bounded future-only time navigation, pan/pinch/zoom, dashed selectable source-bound levels and collision-aware labels. The last candle remains an observed closed exchange candle. Scheduled evaluation times are shown in scenario details. A calibrated price-path model is absent, so the interface explicitly withholds trajectories/targets/probabilities.
- **Correct anchored zoom.** Production browser QA exposed an inherited V13 error: the old formula added future padding to the end index and displaced the candle under a Ctrl-wheel/pinch anchor. The viewport now solves the actual screen-position equation separately for historical windows and right-side empty intervals. An executed regression covers zoom in/out and moving pinch midpoints using observed candles.
- **Contextual Ask VETO.** Visible first/last close, visible bar count, empty future slots and selected scenario join the existing symbol/timeframe/selection/replay context. Pan, zoom, focus and scenario changes retire prior answer actions through the context guard. Answers cite exact scenario objects, distinguish full-slice analysis from a visible historical pan, and refuse one-hour comparisons on 4h/1d. Available 5m/15m/1h data uses the existing prefix-comparison engine.
- **Responsive analysis.** Preserves the existing peek/half/full mobile stops, drag handle, scroll containment and reduced-motion behavior. Adds fullscreen analysis with focus containment, Escape and mobile Back dismissal. Keyboard position follows `visualViewport`; focusing/blurring an input alone no longer moves Send/Close during a click. Submit preserves input focus for touch.
- **Chart resilience.** Native fullscreen with in-app Focus fallback, orientation/resize-aware focus height, render-only error boundary that preserves parent state, existing source retry/abstention states and an evidence memo dependency fix for mobile changes. No new chart library, subscription or service introduced.

## Principal files

| Files | Responsibility |
| --- | --- |
| `src/components/charts/veto-charts-experience.tsx` | Shared workspace modes, navigation, source state, visible context, native fullscreen and preserved integrations |
| `veto-charts-context-panel.tsx` | Contextual evidence/assistant, existing local Watch, sheet/back/focus/keyboard lifecycle |
| `veto-charts-scenario-lab.tsx` | Three research cards with inspectable conditions and canonical citations |
| `veto-charts-error-boundary.tsx` | Renderer recovery without discarding workspace state |
| `veto-charts-v11.css` | Scoped Noir design, mobile controls, fullscreen analysis and keyboard geometry |
| `veto-charts-canvas.tsx` | Small targeted focus-height, conditional color and memo dependency corrections; existing engine retained |
| `src/domain/chart-scenarios.ts` | Source/chronology eligibility guard and ordered opposing invalidation |
| `chart-scenario-research.ts` | Deterministic research contract, explicit unavailable metrics, range prerequisites |
| `chart-intelligence.ts`, `chart-analyst-tools.ts` | Context identity, tool scope and grounded assistant replies |
| `tests/veto-charts-institutional*.mjs` | Causal/assistant contracts and seven-width interaction/recovery QA |

## Deliberately unavailable

There is no calibrated forecast/path model or performance sample, active LLM provider, immutable server Charts forecast ledger, verified Charts-to-outcome/calibration mapping, background monitoring, push delivery or verified order-book liquidity detector. The existing broader VETO outcome/shadow services use different identities and cannot honestly supply Charts win rates. No synthetic paths, future OHLCV, probability percentages or historical P&L were added.

Neutral research describes a condition to test over 12 future closes; it is **not presented as an already evaluated result**. The directional local Scenario Watch continues to evaluate its original closed-bar condition while the page is open. Server persistence and neutral outcome evaluation remain unavailable rather than duplicated in a second local ledger.

## Required follow-up before production

1. Review the stacked Charts lineage before any merge to main, including the inherited Zod 4 migration across authenticated product routes.
2. Physically test Android/iOS Telegram WebView, system keyboard, pinch/Back/safe areas, landscape and assistive technology. Emulated Chromium does not establish those results.
3. Measure device frame times/latency and long-session memory. Memoization/RAF tests are not an FPS measurement.
4. Define authorized, versioned server mappings for Charts hypotheses and actual outcomes before exposing history/calibration. Connect an LLM only through the existing server authorization/tool seam.
5. Resolve a preview hosting blocker described in `PREVIEW.md`; do not change billing, delete services or deploy production implicitly.
