# VETO Charts V54 — Living Market Surface (isolated)
Date: 2026-11-07. Base: V53 PR #729, separate review-only feature branch.

## Implemented
- Reuse the original VETO logo and current Charts shell. A single compact and collapsible
  LIVE strip lives BELOW the actual chart/Intelligence block; chart SVG and
  mobile gestures are untouched.
- One public Hyperliquid WS on the selected metadata-verified market, subscribing to
  **trades + l2Book** with exact spot (@index)/perp identity.
- Strict source parsers reject mismatched instruments, malformed prices/sizes,
  crossed or unordered book, implausible timestamps and repeated batch trades.
  Only visibly open, online tabs connect. Reconnect with capped exponential backoff.
- Bounded 60-second observed execution buckets (not claimed full exchange CVD),
  recent executed trades, top five bids/asks, read-only book imbalance.
- An intentionally limited evidence-only VETO notification: large executed dollar-quoted
  trade >=100,000 quote units or sufficiently persistent imbalanced L2 (3 snapshots,
  >=250,000 quote units and >70% bid or ask), with cooldowns and eight-entry local
  event history. These thresholds describe observations, NOT trading signals.
- Existing Ask VETO opens from the rail. The actual VETO WATCH notification,
  decision engine, paper/execution surfaces, Replay and drawings are untouched.
- Gentle logo pulse on new event; opt-in 0.2s sine audio chime; honors reduced motion,
  true black/light variants, desktop and small-screen density.
- V54 Node source/domain tests added to **build:charts-render** gate.

## Source limitations and guarantees
- This is a real public WebSocket adapter, not an exchange account / broker
  execution connection, and never uses user credentials.
- Browser session LIVE is distinct from VETO Intelligence worker currentness.
- Book orders can disappear; imbalance is not evidence of hidden trade intent.
- The current chart's candles remain authoritative for candle-based Watch and Replay.
  LIVE ticks never mutate or silently retroactively confirm them.
- Source freshness is per trades/book; LIVE requires both to be recent, not just
  an open network connection. A silent/paused source is never advertised as healthy.
- Only USD and USDC quote currencies trigger notional-based event alerts.
  Other quotes still support trades/book UI with correct quote-units.
- Sound is off until manually switched on, never loops, and is not an OS push.
- This V54 event rail is deliberately deterministic, not an LLM generating
  invented market explanations. The agent can later explain its verified
  event packets through the existing Ask VETO context.

## Release gate
- Review-only code committed to dedicated V54 branch.
- Tests are defined and wired; independent native TypeScript, Node, Chromium 390px,
  desktop, actual Android/WebView, exchange live-feed and CI acceptance must pass
  BEFORE merge or production deploy.
- Do not claim a public V54 preview URL until a build of the exact V54 HEAD is
  successfully deployed and inspected.
- Keep PR as DRAFT, stacked on PR #729. No main/production, DB, exchange order,
  provider billing or execution changes.

## Next slices (not included)
- Provider-specific sequence/recovery receipts and enforced market-event replay tests.
- Unified VETO WATCH + LIVE event inbox with user-level persistence/retention.
- Read-only Decision Command projection with explicit independently dated status.
- Verified order-flow scenarios and cross-venue comparison.
- Optional voice narration and server-side alerts; no auto-trading.
