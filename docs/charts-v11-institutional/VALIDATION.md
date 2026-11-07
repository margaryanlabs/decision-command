# Executed validation — 2026-11-05

Runtime source: `7bb5e103` (all runtime files match this commit). Later changes are QA/report artifacts only. Node `24.22.1`, Chromium `155.0.8059.79`.

## Results

| Executed command/check | Actual result |
| --- | --- |
| `npm ci --cache /tmp/veto-npm-cache --no-audit --no-fund` | PASS; locked dependencies, no dependency changes in this increment |
| `npm run typecheck:charts` | PASS |
| `node --experimental-strip-types --test --test-isolation=none tests/auto-chart-analysis.test.mjs tests/veto-charts*.test.mjs tests/charts-market-source.test.mjs tests/charts-security-audit.test.mjs` | **152/152 PASS**: 149 market/source/domain and 3 security-audit unit tests |
| `npm run build` | **PASS, exit 0**; full prebuild/application gates, generated route registry, full app TypeScript, research/firewall/paper/institutional/academy/design-system/worker/Charts tests, production Vite client/SSR and Nitro |
| Scoped ESLint with `--rule 'prettier/prettier: off'` | PASS, zero errors/warnings. Inherited canvas formatting retained to keep its actual renderer diff small. |
| `npm_config_cache=/tmp/veto-npm-cache npm run audit:charts:gate` | **PASS**; current registry audit: 7 MODERATE, 0 HIGH, 0 CRITICAL installed advisories; zero runtime advisories |
| `npm run build:charts-review` + `node scripts/prepare-charts-render-preview.mjs` | PASS; real shared React component, source/interactive feature markers verified, `/veto-charts/` artifact prepared |
| `VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:charts-review-browser` | **11/11 executed workflows PASS** |
| `VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:charts-institutional-browser` | **7/7 widths PASS**: 320, 360, 390, 430, 768, 1024, 1440; landscape 844×390 PASS |
| `VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:charts-v11-browser` | **5/5 widths PASS**: 360, 390, 768, 1440, 1920 |
| `VETO_CHROMIUM_EXECUTABLE=/usr/bin/chromium VETO_CHARTS_QA_OUTPUT=docs/charts-v11-institutional/production-qa node tests/veto-charts-browser.mjs` | **39/39 production React/Nitro checks PASS**, no browser runtime errors |
| `git diff --check` | PASS |

The route generator's unrelated edits to `src/routeTree.gen.ts` and `src/routes/frontier_.h017.tsx` were inspected and excluded from the delivered diff. Running the full build regenerates them locally as part of the existing build workflow.

## What the browser checks actually establish

- Real production React/Nitro route and shared review component open and render closed-candle geometry.
- Symbol/timeframe switching, unavailable-source abstention and recovery; malformed HTTP 200 → HTTP 503 → attributed valid exchange capture in the existing responsive suite.
- Pan, zoom, actual CDP two-finger touch, moving pinch midpoint, final frame/cancellation behavior, future-only pan and bounded future slots without fabricated OHLCV.
- Preserved time anchor on Ctrl-wheel and pinch after the discovered viewport formula repair.
- Crosshair, financial numeric bounds, label/badge collision constraints, Layers/Fibonacci, drawing create/edit/delete/Undo/Redo and touch A/B handles.
- Clean/Intelligence/Scenario Lab retain the viewport; three sourced scenarios and unavailable alternatives; canonical evidence citations and conditional selection.
- Ask VETO consumes the selected scenario/window, answers verified conditions, cites objects and abstains without source data; fullscreen modal focus, Escape, mobile Back and panel Close.
- Replay formation, one-bar-before exclusion, frozen historical data through corrected refreshes, same-closeTime revision invalidation and separate retrospective export without future contamination.
- Raw malformed/duplicate drawing, Watch and Memory archives are preserved for explicit recovery. Valid local observations survive reload with real save times.
- Reduced motion, keyboard controls and tab navigation exercised by the existing suites. Physical screen reader and system keyboard are not emulated proof.

## Bugs found during this delivery

1. **320px header overflow:** mobile layout viewport expanded, moving the fixed dock outside the visible screen. The new test checks content against the requested viewport width, rather than only comparing two already-expanded layout measurements.
2. **Send/Close moved on focus loss:** old `:has(input:focus)` geometry moved the sheet between pointer-down and click. Keyboard geometry now follows `visualViewport`; pointer submit preserves focus. Mere focus no longer claims that a system keyboard opened.
3. **Future-space anchored zoom drift:** production Ctrl-wheel regression exposed the inherited sign/geometry error. Repaired the screen-coordinate equation and verified both wheel and moving pinch in actual Chromium, plus four domain anchor cases.
4. **Stale QA assumptions:** old production tests expected untranslated READY, one ArrowLeft immediately entering history despite future padding, old primary navigation, and a hidden dock merely on focus. Those expectations now target the actual status, empty-time geometry and intended interaction. Price/time tolerances and causal constraints remain enforced.
5. **Review execution evidence:** the review runner now explicitly awaits/logs all 11 Playwright assertion groups and checks its execution count. Earlier empty runner output was not accepted as a successful test count.

## Performance evidence and limits

Baseline review bundle: **465.34 kB JS / 149.20 kB gzip**, **76.48 kB CSS / 15.76 kB gzip**.
Final: **476.48 kB JS / 152.58 kB gzip**, **84.61 kB CSS / 17.18 kB gzip**. No new dependencies or renderer. About 2.4% additional JS corresponds to the scenario contracts, analysis/copilot context and resilience controls; no bundle-size improvement is claimed.

`browser-results.json` records 89 hover frame intervals at 390 and 1440 px, with median/p95/max from the actual headless Chromium session. This is an environment observation, **not physical-device FPS, input latency certification, a before/after speedup or a long-session memory profile**. Stable memoized candle/volume geometry, causal registry layout and gesture scheduling checks are retained.

## Source integrity

Browser QA intercepts requests with the **attributed recorded Hyperliquid BTC/4H capture** already committed under `tests/fixtures`, and pins the browser clock to that capture. Other symbol/timeframe requests intentionally fail. These checks establish interaction and recovery behavior, not current live exchange availability. Product code has no fixture/mock fallback, simulated signals or invented performance.

## Remaining release limits

No physical Samsung/Android/iOS Telegram WebView, actual virtual keyboard, assistive-technology sign-off, authenticated full-product runtime validation after the inherited Zod major migration, long-session memory/device profiling, or current live-market exchange availability sign-off. Newly added render-error recovery is typechecked/built; forced renderer-fault injection was not separately exercised.

The wider scenario forecast/immutable-ledger/calibration/LLM capabilities remain explicitly unavailable; see `IMPLEMENTATION.md`. Seven moderate dependency advisories remain to triage before release. Public V11 deployment is blocked by verified provider quota/billing errors; see `PREVIEW.md`.

GitHub CI is reported separately from these local executions; a provider workflow startup failure does not invalidate or establish a local test result.

## Artifacts

- [Seven-width interaction and frame measurements](browser-results.json)
- [Production React/Nitro result matrix](production-qa/browser-results.json)
- [149 Charts + 3 audit unit checks](checks/domain-and-security.txt)
- [Production build evidence](checks/production-build-summary.txt)
- [11 executed React review workflows](checks/react-review.txt)
- [Desktop composition](screenshots/institutional-1440.png) · [390px](screenshots/institutional-390.png) · [320px](screenshots/institutional-320.png)
- [Scenario Lab desktop](screenshots/scenario-lab-1440.png) · [mobile](screenshots/scenario-lab-390.png)

Earlier baseline screenshots remain untouched under `docs/charts-v11/screenshots`.
