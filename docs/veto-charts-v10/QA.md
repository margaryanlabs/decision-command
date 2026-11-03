# VETO Charts V10 — QA record

## Results

| Check | Result |
| --- | --- |
| Existing V9.1 Charts suite at audit | 46 pass / 3 fail |
| Final `npm run test:auto-charts` | **63 pass / 0 fail** |
| `npm run typecheck:charts` | **Pass** (strict TypeScript, actual chart components, engines, tools, server port and preview entry) |
| ESLint on all modified/new Charts TS/TSX, source adapter, routes and server port | **Pass**, 0 errors / 0 warnings |
| `git diff --check` | **Pass** |
| `npm run build:charts-preview` | **Pass**; builds the actual React workspace with Vite 8.1.5 |
| Complete application Vite client + SSR/Nitro bundling | **Pass** (invoked directly, without pretending the prebuild gate passed) |
| Official `npm run build` | **Blocked**: 23 existing auth search-input type errors across other application sections after route generation |
| Browser integration | **24 checks pass**, zero uncaught page errors |
| Physical Android device | **Not verified**; Chromium touch/keyboard emulation only |
| Production / main | **Unchanged** |

The existing test failures fixed in V10 were Russian resistance intent accidentally matching the word fragment for opposition/risk; Radar returning READY despite too few rows; and a Replay test expecting future candles after passing a cutoff before those candles closed. The Replay guard was retained and the test's time boundary corrected.

### Browser coverage

The executable record is `browser-results.json`. `npm run test:charts:browser` starts the real TanStack React application locally and uses Playwright. It never uses the old standalone HTML mirror. Ready/stale/error fixtures are intercepted exclusively in tests.

- BTC, 4H, validated source and four prioritized objects.
- Three same-data VETO Hybrid layout comparisons.
- Clean / Intelligence / Forensic visibility.
- Exact trendline selection, source anchors and object evidence.
- Zoom reprojects overlays using the current chart geometry.
- Independent Fibonacci toggle preserves the other enabled layers.
- Replay before a BOS hides the future event.
- A **changed source window during refresh** cannot advance the frozen Replay cutoff.
- Overview / Structure / Scenarios / Ask VETO retain market and viewport.
- Selected-object assistant returns real evidence IDs and the explicit disconnected-LLM limitation.
- Conditional scenario annotations are distinct from observed price data and removable.
- Manual horizontal drawing, Undo/Redo, editing and deletion.
- Two-anchor user line persists through reload and can be edited/deleted.
- JSON download includes the exact context, last-closed price type and unsigned provenance.
- Widths **360, 390, 768, 1440, 1920 px**; no horizontal overflow. Price metadata bounds checked separately to catch clipping hidden by overflow rules.
- Mobile panel navigation, returning to the selected chart, keyboard focus and dock hiding.
- Native CDP two-finger pinch and one-finger historical pan.
- STALE / INSUFFICIENT / SOURCE_ERROR suppress automatic intelligence and evidence export.
- Zero uncaught browser exceptions.

### Visual defects found and fixed

| Defect | Correction |
| --- | --- |
| Real React chart still used the desktop 1440 viewBox | Width-aware SVG geometry and a native mobile bar window |
| Long panel stacks and duplicated context | Fixed contextual inspector; Radar/Memory/Research moved to workspace destinations |
| Mobile price/change metadata clipped despite no page overflow | Mobile price metadata stacks vertically; element-bounds regression check added |
| Existing global theme switch overlapped focus control | Hidden only while the Charts workspace is mounted |
| Text glyphs rendered poorly in the mobile dock | Replaced with Lucide icons |
| Touching an analytical object blocked pinch initiation | Unified pointer capture; tap selection only after a stationary gesture |
| BOS labels near the right edge were clipped | Event text switches to an inward anchor near the price axis |
| Wheel/pan zoom could distort overlay alignment under CSS height scaling | Geometry and displayed SVG dimensions use the same width/height |
| Historical cursor could advance after a live rolling-window refresh | Frozen replay source snapshot, verified with changed-source refresh |

Before/after source-unavailable screenshots are directly comparable for layout. Fixture screenshots are marked `QA FIXTURE · NOT MARKET DATA`. The additional `observed-1440.png` / `observed-390.png` show a **recorded real Hyperliquid response**, with its capture timestamp labelled; this record is documentation/test evidence and is never a product fallback.

### Source and deployment boundaries

The public Hyperliquid endpoint returned HTTP 200 with actual candle data through the environment's configured HTTP proxy. A recorded response and request/capture metadata are in `hyperliquid-observed-snapshot.json`. Direct outbound fetches from this headless browser environment returned SOURCE_ERROR; the UI displayed that condition and did not invent data. This distinguishes source availability through the proxy from browser/network availability.

The source is Hyperliquid USD perpetual candles, not a Binance USDT spot feed. The active bar is excluded. Early Replay cutoffs with fewer than 60 contiguous closed candles show INSUFFICIENT; there is no fabricated archive or indicator warm-up.

The official application prebuild regenerates an outdated tracked route registry and exposes existing `/auth` search contract errors. Auth, other routes and research systems are outside this task. Generated unrelated route churn is excluded from the PR. The Charts-specific strict gate and separately compiled React review entry give a reproducible verification path without weakening the global application gate.

The CDN preview uses `charts-preview/main.tsx` to mount the **same** `VetoChartsExperience`, i18n provider and domain modules. It is a real React workspace build; it does not certify the complete authenticated shell, backend, physical Android behaviour or a connected LLM. No production deployment is part of this delivery.

## Reproduce

```sh
npm ci
npm run typecheck:charts
npm run test:auto-charts
npm run build:charts-preview
npx playwright install chromium
npm run test:charts:browser
```

To use an existing Chromium binary, set `CHROMIUM_EXECUTABLE` for the browser command. Browser fixtures remain in `tests/`, not in the production source or preview bundle. For the complete application, run `npm run build`; do not remove its prebuild gate to claim release readiness.
