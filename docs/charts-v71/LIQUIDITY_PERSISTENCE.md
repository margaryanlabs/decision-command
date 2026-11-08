# VETO Charts V71 — Observed L2 Liquidity Persistence

Stacked on V70 PR #747. Source-only, no Supabase, no paid third-party data, no VETO Intelligence authority, no production deployment.

## What actually changed
- Existing V54 Hyperliquid WebSocket already observes one verified market's \`l2Book\` messages. V71 **retains exactly the last 3 validated L2 snapshots from the active, uninterrupted socket**. Older snapshots, hidden-tab/offline windows and reconnects are discarded.
- New \`deriveVetoLiquidity\` verifies:
  - market and quote units (USD/USDC only), source exchange timestamps, strictly increasing sequence and 15-second freshness;
  - descending bids, ascending asks, uncrossed best bid/ask, valid size and price and consistent quote notional;
  - near-touch depth **within ±50 bps of the current bid/ask midpoint**, with side-specific quote totals, bid share and actual spread;
  - **exact same quoted price** appearing in all 3 consecutive snapshots, thresholded by 10% of near-side notional or minimum 10,000 quote units, then up to four strongest repeated price levels.
- New read-only **VETO / LIQUIDITY CONTEXT** card in existing \`VETO LIVE → Стакан\`: quote currency, three-snapshot status, bid/ask depth, spread, repeat price levels, exact venue and times. Nothing overlays the canvas or changes OHLCV.
- No synthetic stop hunt, liquidation heatmap, whale identity, iceberg inference or predictive recommendation: orders may be cancelled and a repeated price does not imply the **same order ID** or a fill.
- Invalid/stale/partial/wrong-market histories fail closed; no stale liquidity badge remains after disconnect.
- Native tests cover multiple snapshots, one-off large levels, mismatched sources, malformed prices/notionals, quote identity, stale and offline.
- Playwright tests cover mobile 390px and desktop 1440px, price labels, no one-off false repeat, unchanged candle count and offline reset.

## Contract and limitations
- ***This is a single-venue visible L2 depth observation, not the full market.*** No across-venue sum, spoofing detection or liquidations inferred.
- A large level observed in three snapshots can still cancel or be replaced between observations. Price equality is not the identity of a persistent individual order.
- Three snapshots may span a fraction of a second. Their existence is not a guarantee of meaningful time persistence. Display the actual UTC observation window.
- Depth is visible liquidity, not necessarily accessible executable volume or guaranteed fill at the observed prices.
- Do not use this card for historical backtests, engine signals or trading decisions.
- \`VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED\` (V67 opt-in) is independent, remains disabled by default; no new licensing grant is implied.

## Verification commands
\`\`\`sh
npm run test:charts-liquidity-v71
npm run typecheck:charts
npm run typecheck
npm run build:charts-render
# Ubuntu with Chromium/Playwright system dependencies:
npm run qa:charts:review-browser
npm run qa:charts:production
\`\`\`
Tests are committed but must run against the exact current SHA before release. Vercel/API daily deployment limit and GitHub Actions zero-job gate remain external blockers until a successful build/QA is demonstrated. Do not treat GitHub mergeable or source-pinned preview READY as full QA.

## Roadmap once V71 passes
1. V72: strong synthetic stress and platform/browser regression tests for stale source and Touch/Replay transitions.
2. Historical order-book recording **only with persistent storage** and full rights; never fabricate a previously recorded order flow.
3. VETO Lens read-only interpretation of recent L2 alongside conditional scenarios, separated from Decision Engine votes until independently calibrated.
4. Supabase Auth, entitlements, server Sentinel, subscription webhook reconciliation and security gates only after user restores production infrastructure.
