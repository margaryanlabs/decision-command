# VETO Charts V55 — Evidence-grade Live Pulse & Reliability

Date: 2026-11-07. Stacked on Draft V54 PR #730; no trading authority.

## Implemented
1. Real Hyperliquid trade/L2 source event timestamps are now used for freshness,
   not the browser's receipt time. A delayed packet cannot falsely renew LIVE.
2. L2 snapshots must be strictly newer than the previous one; repeated or
   out-of-order frames cannot count as three confirmations.
3. Incoming frames over 512 KiB are ignored, the recent trade buckets remain
   bounded to the observed last 60s, and the most recent execution list is
   source-time ordered. On disconnect both feeds become unverified.
4. VETO PULSE (inside the existing compact V54 Flow panel, not a new nav tab)
   compares recent *executed* buyer/seller imbalance and *resting* order-book
   imbalance. It labels agreement, divergence, mixed evidence or unavailable.
   Only three or more recent observed prints and **both fresh sources** allow
   a comparison. This is not a strategy, buy/sell signal or profit probability.
5. Independent per-source age receipts (Trades and L2) are shown only when
   the panel is opened; there is no new overlay over the candlestick chart.
6. Recognize the exchange-defined PURR/USDC genesis spot symbol while not
   accepting arbitrary slash-delimited instrument names.
7. Unit and Chromium 390/1440 browser tests exercise recorded source packets,
   false source cases, agreement/divergence, out-of-order L2, reconnection
   fail-closed and unchanged candlesticks.

## Deliberately not in scope
- Auto trading, personal recommendations, prediction probability,
  full exchange historical CVD, multi-venue consensus, heatmap, server alerts,
  live Decision Engine integration or background monitoring.
- No JWT/token/auth/account side effects, databases, worker/deployment edits.

## Release
- Preview-only Render route after exact SHA passes configured gates.
- Keep V55 review PR in Draft, stacked on V54. Native build, Browser tests
  and recorded Hyperliquid fixtures are NOT evidence of continuous provider
  uptime or physical Android latency.
