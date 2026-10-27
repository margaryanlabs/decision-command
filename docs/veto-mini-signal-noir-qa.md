# VETO Telegram Mini App — Signal Noir visual readiness

**Scope:** `/command-mini` on PR #689. The original `/command-web`, Decision Engine, Supabase, Railway and production settings are unchanged.

## Design contract

- An obsidian / warm-copper system, no outside font or image service required.
- Home: static navigation hub. The opening animation/technical ornament is decorative and does not simulate prices or LIVE connectivity.
- LIVE: only verified completed-bar market observations; independent original VETO worker health is explicitly read-only.
- Chart: dynamic Hyperliquid closed candles, point-in-time overlays, accessible OHLCV candle inspector; horizontal scrolling must not move the inspector.
- Eye: preserve the original VETO globe and provenance, readable source details on small screens.
- AI: separate the public-world and VETO-read-model evidence routes, show missing/expired status, do not invent entry levels.
- Agent: visually intentional locked execution state. No active orders, deposits or API-key collection.
- Navigation: six bottom targets in Telegram; 44px+ reachable controls; responsive at 320 / 360 / 390 / 430 / 768px.
- Reduced-motion users get no unnecessary animated UI.

## Source / verification boundary

The UI can render without Supabase. The VETO Core data panels will explicitly report the read model unavailable until original worker publications are fresh. A GREEN-looking cosmetic display is not proof of worker operation. Never show missing/stale data as LIVE.

The `veto-visual-2026.css` file is imported by the Telegram route **after** the base component stylesheet. It is scoped to `[data-veto-surface="TELEGRAM"]` and must not change the original web client.

## Release checklist after Supabase is restored

1. Run `npm run typecheck` and `npm run test:command-mini` locally or in a working CI environment. Confirm a successful build. Source-string checks alone are insufficient.
2. Inspect the six screens at widths **320, 360, 390, 430 and 768px**, including Android WebView, iOS Telegram and a folded/unfolded viewport.
3. Open Chart with 1m, 15m, 1h and 1d bars. Change asset, toggle overlays, inspect an individual candle by tap and next/previous buttons, scroll the plot horizontally, and verify the OHLCV tray remains stationary.
4. With all public APIs offline, confirm the main screen and navigation still work, Chart says observations unavailable, VETO AI abstains, and Core Status never shows a fabricated admission.
5. With the original Supabase online, confirm a current worker heartbeat, independently fresh state/safety, bounded read-model polling, correct `INSUFFICIENT` multimodel fallback and conflict rejection.
6. Open VETO AI with a market question, a no-asset finance question and a NASA/USGS question; verify provenance and refresh/expiration.
7. Test reduced-motion, focus rings, screen reader section names and the on-screen keyboard not covering the AI input.
8. Release a reviewed preview first; only merge/promote production after functionality and mobile QA pass.

## Known current blockers

- GitHub Actions jobs are returning `startup_failure`, before test execution.
- Supabase project `iabqsmenoiksrnyoxabz` last returned a pausing/unavailable state.
- Existing READY Vercel preview predates the Signal Noir revision, so it is **not** a verified visual test of the current PR head.

This is a working implementation branch with outstanding QA, not a certified production release.
