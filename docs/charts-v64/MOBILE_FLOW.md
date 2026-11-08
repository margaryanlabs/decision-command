# VETO Charts V64 — Mobile Flow & Compact Analysis

## Purpose

Video-review follow-up to V63 (stacked draft). On a 390px phone the workspace had **two main navigation rows** (upper `v18-tabs` plus lower `v10-mobile-dock`), leaving fewer vertical pixels for candles. The lower "Chart" destination was incorrectly highlighted while Time Machine was open, and tapping Chart did not reliably dismiss the timeline. The "More" panel could cover too much of a narrow display and did not have a backdrop dismissal surface.

## Implementation

1. **Single visible main phone navigation** at viewport width `<=700px`: `v18-tabs` is visually removed. The existing five-button bottom dock remains: Chart, Ask VETO, Scenarios, Memory, More. Time Machine stays reachable from the chart toolbar and More; Analysis/Evidence remain reachable from More and the chart's contextual controls. Tablets and desktop retain upper nav.
2. **Navigation derived from actual UI state** using `activeMobileChartDockTarget`. No Chart highlight when timeline, research, or a non-dock inspector is active. A visible More menu always takes priority. The active destination has one `aria-current="page"`, and More exposes `aria-expanded`.
3. **Reliable mobile routing:** tapping Chart closes any active Time Machine panel, research sheet, More popup and sheet-fullscreen UI without silently exiting Replay, changing OHLCV, resetting drawings, or moving the viewport. Ask/Scenarios/Memory open one coherent panel instead of layering it over Time Machine. Other shortcuts already reuse the existing navigation functions.
4. **Contain the More menu:** an accessible backdrop closes it; the list is vertically scrollable with `overscroll-behavior: contain`, a bounded viewport height, and a sticky title. Opening the popup moves keyboard focus to its first action; Escape or backdrop dismissal restores focus to the More trigger. Existing research commands remain accessible.
5. **Compact overview:** analysis Overview starts at the existing `peek` stop; Ask, Scenarios, Evidence, Memory and research start at `half`. All preserve the existing expand control and gesture, while the keyboard inset handling remains unchanged.

## Safety / explicit non-goals

The changes are UI layout and navigation only. No changes to exchange source calls, candle timelines, structure/level calculations, forecast/scenario probabilities, source receipts, saved drawings, crypto symbol identity, Replay calculations, order execution, background watchers or user storage schemas. No production deploy/merge.

Do **not** hide the bottom dock during navigation. Its original accessibility, touch/click suppression, press targets and safe-area padding remain intact. Keep V46 keyboard-safe Ask composer and V60 mode geometry. V64 does not claim a redesigned chat UI, rebuilt Market Memory, or replaced chart pan/pinch.

## Acceptance

- `npm run test:charts-mobile-flow-v64`: route precedence and sheet-stop unit contracts.
- `npm run test:charts-mobile-flow-browser-v64`: recorded Hyperliquid BTC/4h fixture in Chromium 390px/1440px; top tabs phone-only hidden; one correct active dock; More outside/Escape dismissal; overview peek & expansion; scenarios/Ask/Memory; Time Machine return to Chart; no chart close-price, OHLCV count, or horizontal overflow drift.
- Test V46 through V63 regressions and TypeScript before merge.
- Manual Android verification (Samsung Telegram/browser): pointerdown/click exactly once, More backdrop, sheet header dragging and resize, keyboard focus, 5M/4H, source mismatch, Replay, Clean/Smart/Pro, pinning candle A/B.
- Publish only a source-pinned static review after passing QA. Do **not** claim V64 preview available or a successful device test until verified. Vercel had reported a build-rate limit on V63; do not publish via production as a workaround.

## Follow-up backlog

1. Native chart + inspector gestures on Android, using actual device measurements.
2. Progressive disclosure of Timeline/Market Memory and evidence cross-links.
3. Faster in-chart Ask VETO experience without duplicate scrolling or unreadable panels.
4. Revalidate V63 conditional badge overlap with real fixture containing source-backed scenarios.
