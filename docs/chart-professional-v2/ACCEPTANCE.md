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

## Stage 02 · verified viewport fix

The [published deep-history review](https://54302042.veto-chart-professional-review.pages.dev/veto-chart-engine-comparison?lang=ru&history=deep) at `d5b487b08c2bed272786b0e37179226f1f60011d` passed the browser run on 3,000 closed bars. KLineChart kept the native range `2842:2961` when resized from 1440 to 390 px. After scrolling 1,000 observed candles into history, the SVG and both Canvas renderers showed the same rightmost bar. The old SVG window contained no later evidence. Replay advanced from 2,988 to 2,989 revealed candles and restored the captured snapshot after returning to the last bar.

| Renderer | Desktop pan FPS | Chromium task time in pan | Reported JS heap | Cold ready | Warm switch median |
|---|---:|---:|---:|---:|---:|
| VETO SVG | 58.1 | 126 ms | 9.9 MB | 2,270 ms | 80 ms |
| Lightweight Charts | 60.8 | 99 ms | 12.6 MB | 2,022 ms | 149 ms |
| KLineChart | 58.4 | 140 ms | 18.9 MB | 1,535 ms | 133 ms |

Cloud Chromium at 1440 × 900, with 3,000 bars loaded and a window near 120 bars. Cold ready is one sample per renderer with disk/browser cache disabled and includes navigation, network and chart load. Warm switch is the median of three switches in a single loaded page. Heap is browser-reported JS heap and task time is Chromium's cumulative main-thread task measurement during the pan. Neither measures native memory or physical-device CPU utilization.

- [Desktop capture](evidence/deep-history-desktop.jpg)
- [390 px capture](evidence/deep-history-mobile.jpg)

Cloudflare reported 395 passing tests, three TypeScript checks and a successful deployment. The remaining Stage 02 parity checks are editable drawings, scenario focus, linked charts, touch and sustained workload.


## Stage 15/16 · consolidated comparison preview browser evidence
- Immutable preview: https://fb1d3e13.veto-chart-professional-review.pages.dev/veto-charts?professional=1&lang=ru ; exact revision 8f8f0156c8ed9e084d883b81933856b0b2339306, deployment fb1d3e13-71e1-4377-b3db-01306d9a65ff published 2026-11-27 03:19:06 UTC. Build: 65+307+107+12=491 scoped tests passed, three TypeScript checks and Vite publication. Chunk size warning >500 kB remains.
- Cloud Chromium live preview: initial desktop observation was WITHHELD; subsequent run waited for READY and used actual preview, no fixture interception. Opened comparison, selected four charts, aligned interval to 4H. All three secondary panes reported PRIMARY and observed relative results (same-market controls, not proof of different-asset correlation). Home selected close 1795147199999; Escape cleared it.
- Dark theme at widths 320,360,375,390,430,600,700,820,1024,1440: viewport width equaled document scrollWidth in each case; 120 primary bars, 3 secondary panes, READY, zero measured overflow within panes or alignment controls, zero page errors in the second run. Light theme at 1440 also retained these properties. Physical Fold/touch, landscape, English browser run, different-market shared requests, latency/FPS and accessibility assistive technology remain unverified.
- 71c4e648 adds optional VETO_MULTI_CHART_QA=1 fixture regression to the workstation browser harness for distinct-market source ownership and ten widths; newly added harness itself has not been run. Cloud browser temporarily returned HTTP429 before successful second run. Production not modified. This is scoped acceptance evidence, not final integrated release approval.


## Stage 17 · distinct-market and remaining viewport receipt
- Same immutable SHA 8f8f0156, actual public Hyperliquid data, English Chromium. BTC 4H primary, two ETH 4H secondary panes and one BTC 4H secondary. Source ownership FETCH, SHARED, PRIMARY. One ETH/4h candleSnapshot request observed on selecting first ETH; no additional requests observed between selecting second ETH and completing the interaction. This is a bounded observation, not a sustained traffic benchmark.
- Both ETH panes displayed 41 matched log-return pairs, 20 Nov 03:59–26 Nov 23:59 UTC, BTC -2.55%, ETH -3.23%, difference -0.67 pp (unrounded inputs), Pearson log-return correlation 0.911. BTC self-control 1.000. No fixture interception, no trade authority. Quote-currency returns only; descriptive, not forecast.
- 1280x800, 1920x1080, 2560x1440, 844x390 and 1000x820 all retained three additional panes, exact viewport/document width equality, zero measured pane overflow, zero captured page errors. English HTML language confirmed. Combined with preceding receipt: all 13 specified widths and two landscape-shaped viewports observed. This is emulated Chromium, not physical Fold or exhaustive language/texture/gesture/accessibility coverage.
- Baseline compare API returned branch 587 ahead/0 behind and 103 changed-file entries, none marked removed and none outside broad chart-adjacent paths; this is a path-level scope check, not semantic assurance against unrelated edits within shared files. No production merge or release.


## Stage 17 · live flow, conditional research, local risk and Replay
- Exact immutable preview 8f8f0156 / fb1d3e13, English Chromium 1440x900, real Hyperliquid BTC. Three observations spaced 3.5s apart: LIVE, both independent source freshness flags true, PAIRED, CVD OBSERVED; pulse changed SELL_ALIGNED to DIVERGENT. Trade table contained actual timestamped prints. Volume Intelligence correctly remained WITHHELD during warmup; positive baseline, anomaly/depth and sustained reconnect receipts still required. No page errors captured.
- English Chromium 390x844, same immutable build, BTC/30m verified extended research, two CONDITIONAL hypotheses, no trading authority. Hypothetical risk inputs equity $10,000, leverage 2, risk 1%, estimated round-trip costs 0.1%; local result loss budget $100, notional ceiling $9,905.50, invalidation distance 0.91%, MODEL_REVIEW_ONLY and firewall NOT_REQUESTED. Not real capital, margin, position, or a trade authorization.
- Starting ABOVE Watch entered WATCHING and one local Memory event. Replay entered at close 1795748399999 versus current 1795750199999, backward step 1795746599999; Watch, risk and observation log hidden, challenge withheld, trade authority false. Exit restored current close, Watch and single receipt; risk inputs reset (WAIT). Exact document width 390 throughout, no captured JS errors. This is a foreground/session observation, not persistence or full scenario confirmation/invalidation.
- Initial mobile run timed out on a hidden interval option because the script did not open the actual details menu. Corrected interaction opened the menu and passed. No fixture interception; no actual server RPC, authenticated Memory, Ask response or Paper start executed. Production unchanged.


## Stage 17 · consolidated build receipt — 27 November 2026
- Immutable preview https://d5c077cb.veto-chart-professional-review.pages.dev/veto-charts?professional=1&lang=ru ; exact code revision 70e337273ad161de95d5039560930fd77846d2eb ; deployment d5c077cb-dac6-4d30-82f0-506cf146d0e3 succeeded at 04:17:19 UTC. Verified deployment metadata and build logs: 67 engine + 307 AutoCharts + 109 workstation/contract + 12 selected language tests = 495/495 passing; three TypeScript checks and Vite publication succeeded. Chunk >500 kB warning persists.
- This supersedes failed build 585d22fa (two obsolete Ask authorization source assertions). No weakening of runtime owner checks. Prior browser receipts on 8f8f0156 remain valid only for that revision.
- New browser attempt rejected before execution: Cloudflare HTTP 429, code 2001, retry-after 70825 seconds. Respect cooldown; no quota increase or repeated requests. No browser verification of this revision, physical Fold, authenticated backend behavior, sustained feed performance, or release approval claimed.
- Release disposition: BUILD PASS / BROWSER BLOCKED / AUTHENTICATED E2E UNVERIFIED / PRODUCTION HOLD. No production deployment or account/database mutation.


## Final functional acceptance — 2026-11-27
Tested source revision: `b6561cfa2c0bd4e0b4cd60ff1e8ab24a4dc5431e` (not a published build). Latest confirmed working owner preview remains [3aceb040](https://3aceb040.veto-chart-professional-review.pages.dev/veto-charts?professional=1&lang=en), commit `1effed564e2fa13c99775df8e689064e9561aa05`. Cloudflare deployment 97f8fb5b for tested source was queued; local Chromium network check failed DNS. No new browser screenshot or integrated build result.
 
Local Node v22.16.0, dependency-free isolated source subset. Source files reconstructed from exact GitHub response and verified with git hash-object:
- `src/domain/veto-charts-v176-memory-replay.ts`: `e4acca81eb5183c5176a012293db6ef0c5604707`.
- `tests/veto-charts-v176-memory-replay.test.mjs`: `d473b460b076c222efeba5cf27de51dcde80b3e8`.
- `src/domain/veto-price-format.ts`: `3a8aba75f9e4d39710a5e6179123ca2fe57f994d`.
 
`node --experimental-strip-types --test tests/veto-charts-v176-memory-replay.test.mjs`: **4/4 passed**, no skips. Tests cover registration time, exact horizon, observed chronology, duplicate decisions and marks. This tests recorded decision chronology, not the complete chart Replay engine or actual server authorization.
 
Six isolated drawing price checks against exact source: **6/6 passed**, no skips. Binance tick 0.05 formats 123.478123 as 123.50; unchanged text preserves 123.478123; editing to 124.05 returns 124.05; Hyperliquid perp szDecimals 3 formats 123.478123 as 123.48; missing metadata 12345.6789 formats 12345.68 without grouping; 1.5e-17 stays nonzero. This proves formatter behavior, not visual drawing editor or persistence.
 
Existing successful baseline build (498 tests, three TypeScript checks) is historical evidence, not a receipt for the current SHA. No production changes. All integrated gates remain pending.
