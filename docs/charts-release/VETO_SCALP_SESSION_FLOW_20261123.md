# VETO Scalp · session order flow

Status: **IMPLEMENTED / QA PASSED** for the scoped Hyperliquid monitoring workflow in the isolated candidate.

- `/scalp?symbol=BTC|ETH|SOL` exposes the routed instrument and a link back to its chart. Markets links into Scalp with the selected instrument. Unsupported symbols display an explicit availability message.
- Scalp reuses the terminal's validated Hyperliquid subscription and bounded observation window. It displays the supplied resting bids and asks, observed executions, spread, venue time and session CVD. Footprint, observed volume profile, POC, value area and depth heatmap use the existing chart order-flow functions.
- Replay selects a recorded snapshot inside the recent browser session and filters executions to those seen at or before its venue timestamp. Connection resets clear the window. Hyperliquid L2 delivers independent snapshots. Incremental sequence reconciliation and L3 cannot be established from that stream.
- The SSR build and real Chromium workflow passed across 320/360/375/390/430/600/700/820/1024/1440 px. Book and trades, BTC-to-ETH switch, replay, the L2 heatmap, chart identity link and unavailable Forex were exercised. Live provider frames passed through a local transport relay in browser QA because isolated Chromium could not open the direct outbound websocket. A direct Node websocket independently received actual L2 and trade frames.
- A production rollout still needs venue/data rights review for this separate workspace. Licensed historical replay, additional venue adapters and sequencing, execution, broker order controls and the cross-venue scanner are separate work units.

[Hyperliquid WebSocket subscriptions](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions)
