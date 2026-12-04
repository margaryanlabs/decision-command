# VETO Multi-Venue · Kraken Spot L2 / Trade Tape

Date: 2026-11-23. Branch: `feat/veto-kraken-spot-l2-20261123`. Base: `feat/veto-multivenue-l2-tape-20261123` (PR #926). **Draft / Not deployed**.

## Engineering delivery
- Adds the eighth source mode in VETO Scalp: Kraken Spot for BTC/USD, ETH/USD and SOL/USD.
- Public Kraken WebSocket v2 book depth 25 and trade subscriptions are separate provider-bound frames. No keys, accounts or order execution.
- Correctly preserves decimal text from Kraken numeric tokens before JSON decoding; CRC32 checks the best 10 asks followed by best 10 bids on every book snapshot/update. The official published checksum sample is 3310070434 (independently recomputed).
- An update is invalid until a verified snapshot exists. Deleted levels, ordered updates, 25-level truncation, uncrossed book and stale timestamps are enforced. Any CRC mismatch resets book and reconnects rather than painting fabricated liquidity.
- Captures batched taker-side trades with venue-stable IDs, observed session CVD, Time & Sales, and the existing Footprint, Volume Profile and heatmap components. Controls retain the exact USD quote for Kraken and USDT for CEX perpetuals.
- Joins the existing shared multi-venue stream interface and venue selector without modifying Hyperliquid, Binance, Bybit or OKX routing, user keys, Supabase, HELIX, execution, billing, Render, or release refs.
- New fixture suite `tests/veto-kraken-venue-flow.test.mjs` is registered under `npm run test:charts-multivenue`; the pre-existing phase 1 fixture suite is preserved.

## Source specifications
- [Kraken WebSocket v2 L2 book](https://docs.kraken.com/api/docs/websocket-v2/book/)
- [Kraken WebSocket v2 trades](https://docs.kraken.com/api/docs/websocket-v2/trade/)
- [Kraken v2 CRC32 depth integrity](https://docs.kraken.com/api/docs/guides/spot-ws-book-v2/)

## Further release requirements
1. Run the native multivenue fixture suite, both TypeScript checks and Vite/Nitro build on this exact commit.
2. Verify actual Kraken public frames in browser/Node across BTC, ETH and SOL, including CRC32 validation after inserts/removals, 25-level trimming, reconnect, idle, stale timestamp and quota behavior.
3. Run hosted QA on Render LABS with exact deployment SHA, source-labelled Scalp/Charts checks, 320–1440 responsive + Fold checks.
4. Verify market-data publication terms and feature requirements before any commercial public display or long-term redistribution/storage; do not obscure source or transport origin.
5. Maintain the Draft / no-deploy boundary until the stacked PR #926 and parallel integration #925 are reconciled.

## Remaining architecture
The selected-venue browser stream is a useful truthful monitoring foundation, not yet the pooled server-side market-data gateway. Next milestone: venue workers, shared fanout, entitlement-aware source routing, server timestamp and latency QC, historical L2 capture, cross-venue comparison for matched instruments, and the full all-assets catalog.
