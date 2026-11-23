# VETO Multi-Venue Market Flow — Phase 1 Delivery
Date: 2026-11-23 UTC.
Base: integration/veto-global-research-release-20261123 @ bbb8531cd2d34151a0412e613a7731c427d16d95.
Branches: #926 venue selection and the stacked market-data hardening branch. Draft candidate.

## Purpose
End the implicit dependency on Hyperliquid for Scalp DOM/Time & Sales while
preserving existing native Hyperliquid functionality and existing Charts data,
HELIX live execution, credentials, auth, billing, Supabase and Render LABS.
No user money, order placement, operator flip or release was performed.

## Implemented source in this branch
- One venue + market selector: Binance Spot / USD-M Futures, Bybit Spot / Linear
  Perpetual, OKX Spot / linear USDT SWAP, Hyperliquid perp.
- BTC, ETH, SOL only in phase 1. No claim of general all-market entitlement.
- Binance Spot opens WebSocket diff depth and raw trades before fetching its
  REST snapshot. It buffers updates, verifies U/u continuity, applies zero-size
  deletions and publishes top 20 inside the known snapshot bounds. A gap clears
  the book and restarts synchronization. Published depth uses venue event time.
- Binance USD-M uses the documented /public depth and /market aggregate-trade
  routes. Both sockets share one lifecycle and close together on failure.
  Depth is a venue top-20 snapshot. Aggressor side follows the buyer-maker flag.
- Bybit level-50 snapshots and incremental deltas; do not process deltas until
  a real snapshot arrives. Explicit no checksum certification.
- OKX public books channel snapshot + sequenced deltas; fail-stop and reconnect
  on prevSeqId gaps; separate trade tape. No privileged L2-TBT claim.
- OKX linear SWAP quantities normalized from contracts to base currency only
  after exact live instrument metadata verifies ctVal, ctValCcy, instId, ctType
  and state. If verification fails, no SWAP order flow is published.
- Every data packet retains an exact venue+base instrument namespace; no
  Hyperliquid fallback on CEX failure. Null data rather than wrong-source data.
- Stream freshness, malformed data, crossed book, bounded buffers, deduplication,
  gap reconnection, background/offline pause and session-CVD resets. The CEX
  publisher coalesces updates to one UI tick per second. Replay retains one
  stable source snapshot per five-second slot across the session window.
- Main VETO Charts now also has a Binance Spot / USD-M Futures CEX Order Flow panel for BTC/ETH/SOL with exact source, actual top-20 DOM, tape, source status, session CVD and a link to full Scalp. This does not imply comparable live L2 coverage in the other Charts asset classes.
- Existing VETO footprint, session volume profile, recorded heatmap use the
  same normalized VetoLiveTrade/VetoLiveBook shapes. Their caption uses actual venue.
- Source-quality disclosure in Scalp, responsive horizontally scrollable
  venue selector, English/Russian Scalp labels.
- Fixture tests for identity, Binance snapshots and aggressors, Bybit delta
  reset/deletes, OKX sequencing, contract multiplier, crossed books.
  Test script registered in qa:charts-v134-candidate.

## Important limitations
- Phase 1 is *per-view browser public WebSockets*, NOT the final pooled Render
  server-side market-data gateway or fully licensed redistribution pipeline.
- A provider's public feed does NOT grant commercial redistribution rights.
  Owner development/private QA may proceed only to the extent permitted by
  that provider's terms, location rules and data licensing. Do not route
  through unauthorized endpoints, bypass geo-controls or misrepresent status.
  Commercial rollout requires explicit rights/entitlement review.
- Public browser WebSocket clients disclose the connecting user IP to each selected venue. A future backend gateway should make data collection centralized and rights-aware.
- The stacked candidate passed 744 release-gate tests, both type checks
  and Vite/Nitro SSR. Direct provider sessions verified books and tapes for
  all twelve BTC/ETH/SOL combinations across Binance Spot, Binance USD-M,
  OKX Spot and OKX SWAP. Hosted Render LABS, physical Fold and direct browser
  acceptance remain pending. Bybit's official sockets did not connect from
  the isolated QA environment. The final Auth probe timed out once, then passed
  with SSR, integration, trader and merchant gates on retry.
- Chromium verified BTC Scalp book/tape, switching, replay and heatmap across
  Hyperliquid, Binance Spot, Binance Futures and OKX Spot at 320/390/820/1440.
  A local QA relay carried live exchange frames. The main chart only mounts
  the live Binance panel outside historical replay.
- Binance top-20, Hyperliquid snapshots, Bybit unchecksummed incremental and
  OKX unchecksummed incremental data are different quality levels. Do not
  claim a professional full-depth consolidated book from these observations.
- Bybit sequence ordering alone does not prove no missed packets without
  checksum/backfill. OKX checksum verification is a follow-on gate.
- Browser socket freshness is bounded, but no cross-venue clock normalization
  sufficient for lead/lag claims is in this phase.
- Scalp consumes all seven venue/market adapters. Main Charts consumes Binance Spot/USDM through a separate CEX flow panel for three assets. The original main Charts native Live Strip remains Hyperliquid only until server gateway and source-capability gates are integrated; Binance candles remain independently sourced.
- No licensed history or durable replay. Session replay only; no fabricated
  historical depth or CVD. No general liquidations coverage claim.
- Crypto market feed identity is separate from authenticated Exchange Command
  account and from HELIX execution permission.

## Next delivery waves
P0.1 Local release gate and native tests completed on the stacked candidate.
P0.2 In a hosted QA on Render LABS, prove connection and book/tape updates from
each *exact* provider, validate by comparing provider snapshots and independent
trades; 429/451, restricted regions, metadata failure, reconnect, timestamp,
checksum and memory/fanout behavior. Do not use VPN bypass.
P0.3 Add Bybit data integrity checks, OKX checksum, venue-specific health
budgets and market discovery beyond 3 symbols.
P1. Build a centralized source-neutral ingestion/fanout gateway on Render LABS:
venue workers, book sequencer, event bus, consumer API, hot replay storage,
quota/backpressure, monitoring and provenance. Frontend Scalp and Charts both
consume a certified gateway, not separate browser WebSockets.
P1. Connect Cross-Venue comparative scanner only for matched instruments
with price/quantity normalization and exchange clocks. Never merge Spot/Perp
liquidity into one executable book; distinguish currency, fees and depth.
P1. Complete partner/provider contracts for commercial display and persistence.
P2. Coinbase, Kraken, Bitget and other per-venue adapters with independent
scoped acceptance, then equities/FX/indices/commodities via authorized providers.
P2. HELIX execution remains independently gated by account, consent, risk,
position, exchange reconciliation and security QA.

## Acceptance checklist
- [x] Native Node tests and both TypeScript checks on the candidate runtime files
- [x] Vite/Nitro SSR build on the candidate runtime files
- [ ] Hosted provider WebSocket frame evidence for all seven venue/market modes
- [ ] Provider symbol listings match selected symbols and market types
- [ ] Sequence/disconnect, long session, stale-frame, no-lookahead and buffer QA
- [x] Live OKX SWAP contract metadata and base-unit conversion for BTC/ETH/SOL
- [ ] Mobile 320/360/375/390/430/600/700/820/1024/1440 + physical Fold
- [ ] Commercial display rights, storage and contract review
- [ ] No merge, no deploy until release gate and parallel PR reconciliation

Primary source docs:
- https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md
- https://developers.binance.com/en/docs/products/derivatives-trading-usds-futures/websocket-market-streams/Connect
- https://bybit-exchange.github.io/docs/v5/websocket/public/orderbook
- https://www.okx.com/docs-v5/trick_en/
