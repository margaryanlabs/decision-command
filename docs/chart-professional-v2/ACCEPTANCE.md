# Acceptance evidence

## Stage 00 · real preview

- [Immutable Chart preview](https://25ed6000.veto-chart-professional-review.pages.dev/veto-charts?lang=ru) at `c6563ee621b0f7e4605899b06020d8805eb1ad9a`. The Pages deployment API confirmed the branch and exact commit. Chromium loaded the existing React terminal and SVG candles in RU at 1440 × 900 and 390 × 844 without JavaScript page errors.
- Market receipt showed BTC/USD, Hyperliquid Perpetual, 4H, last closed candle 2026-11-25 03:59 UTC, observed close 59,385. The preview also displayed a separately labeled live MID and forming REST candle.
- [Production Chart](https://vetointelligence.com/veto-charts?lang=ru) rendered the same historical candle on the public route and includes the VETO Global shell. Static review server parity, authenticated state, persistent notifications, Paper writes and Ask VETO backend require separate acceptance.
- Screens at both widths captured the reference Chart. The mobile document measured 390 px wide by approximately 2,168 px tall despite an 844 px viewport. Desktop document height measured approximately 2,432 px. The mobile plot, analysis sections and dock need layout acceptance at Stage 03.

## Stage 01 · source inventory and regression checks

- [Feature inventory](FEATURE_INVENTORY.md) covers market sources, Chart functions, product integrations, state, visual evidence and validation gaps.
- The existing Chart browser suite passed 14 fixture viewport checks, desktop interactions, mobile gestures and a separate real Hyperliquid history probe. Fold-like sizes are emulated. A physical Galaxy Z Fold 5, accessibility device checks and all target dimensions remain part of later visual acceptance.
- Current preview gate passed 298 AutoCharts tests, 80 Chart/workstation tests and 12 selected localization tests. Both Chart and project TypeScript checks passed. Full localization suite reproduced the baseline Eye Lite shell failure at `tests/veto-charts-language-contract.test.mjs:204` with 30 passing. Eye source and its production checks are outside this change.
- Provider and authentication claims are limited to the runs above. Fixture flows never constitute proof of authenticated backend writes, cross-device restoration or durable delivery.

## Stage 02 · renderer comparison, first pass

A headless Chromium run captured one real Hyperliquid response at 2026-11-25 07:56 UTC. It returned 241 rows. The production analyzer admitted 240 contiguous closed candles; the three renderers received those same bars and nine VETO objects from the same registry. The test checked source identity, engine switching without another fetch, object selection retention, desktop pan/zoom range changes and absence of horizontal overflow on desktop and mobile. The two model tests check closed price, identity and provenance, and withholding evidence after a gap.

| Engine | 1440 px DOM nodes in plot | Pan FPS | Zoom FPS | 390 px DOM nodes in plot |
|---|---:|---:|---:|---:|
| VETO SVG | 191 | 61.4 | 60.7 | 187 |
| Lightweight Charts 5.3.0 | 31 | 60.0 | 58.4 | 31 |
| KLineChart 10.1.1 | 22 | 59.7 | 58.3 | 22 |

FPS measures requestAnimationFrame cadence during scripted gestures on this runner. Native decorations vary by engine. SVG's initial route readiness and subsequent Canvas engine switch readiness are different operations and are retained as diagnostics in the browser output. These checks establish basic behavior and provide a baseline. They do not rank engines by real device performance or certify feature parity.

Next gate requires large scrollback, separate cold and warm timings, sustained input and feed profiling, CPU/memory, touch and resize, and verification for drawings, replay, object hit testing, comparison synchronization and scenario focus in any candidate. Stage 03 visual implementation follows the owner's acceptance.

## Stage 02 · deeper history and renderer interactions

The comparison has a 240-bar profile and an optional history profile up to 3,000 verified closed BTC 1H bars. Both use the existing Hyperliquid ingestion checks. Analysis still operates on up to 240 contiguous bars. All engines use the same selected evidence and transfer the observed right-edge timestamp and bar count when switching. Canvas hit testing is limited to confirmed levels and trendline segments. Replay reveals one closed candle at a time from the captured exchange snapshot.

The browser harness supports both history depths and reports Chromium task time, JS heap and animation-frame cadence. Use `VETO_DEEP_CHART_QA=1 npm run test:chart-engine-comparison-browser` for the deeper profile. Browser heap covers JavaScript allocation only. KLineChart and Lightweight Charts still require acceptance for manual drawings, scenario focus and multi-chart synchronization.

The first published deep browser run at `e26771a` rendered exactly 3,000 closed BTC 1H bars from one Hyperliquid request. All three engines displayed the same receipt at 1440 and 390 px. Replay revealed 2,988 bars at 19:59 UTC and 2,989 at 20:59 UTC on 24 November. It restored the original snapshot when returning to the end.

| 3,000-bar desktop workload | Pan FPS | Chromium task time | JS heap |
|---|---:|---:|---:|
| VETO SVG | 59.3 | 100 ms | 8.4 MB |
| Lightweight Charts | 59.8 | 84 ms | 15.8 MB |
| KLineChart | 59.9 | 138 ms | 14.9 MB |

These are single-run diagnostics from a shared browser session. The heap includes shared app allocations and may include objects awaiting garbage collection. The run showed KLineChart viewport drift after resize and engine switches. The follow-up defers range publication while the host dimensions change and restores geometry from the tracked candle window.

The browser also clicked displayed resistance lines on each Canvas plot and opened their Hyperliquid evidence. The evidence assertions used native pointer events against rendered chart coordinates.
