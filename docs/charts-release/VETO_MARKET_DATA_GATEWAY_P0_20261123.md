# VETO Market Data Gateway P0 — Server-Side Read Model (Draft)

Date: 2026-11-23. Base: PR #928 (stacked on #926 and #925).
Branch: `feat/veto-market-gateway-p0-20261123`.
**NOT DEPLOYED; no production configuration changed.**

## Concrete code delivered

1. Corrected Binance USD-M split WebSocket routing:
   - top-20 partial-depth snapshots: `wss://fstream.binance.com/public/stream`
   - aggregate trades: `wss://fstream.binance.com/market/stream`
   - both distinct source-bound sockets must be healthy; not an invented single `/market` feed.
   - Binance Spot keeps its own existing combined stream.
2. Corrected OKX public WS URL to `wss://ws.okx.com/ws/v5/public`: public port 8443 was retired on **2026-10-31**.
3. Pure `veto-market-gateway-core.ts` with source-keyed state, per-connection epoch,
   revision fanout listeners (64 max), bounded live depth and tape, deduplicated
   session CVD, freshness expiry, disconnect/gap clearing and no mixed-venue data.
4. `veto-market-data-gateway.server.ts`: process-local demand-driven, shared
   upstream worker for each venue+asset, up to 12 active workers per Node process.
   Binance USD-M has **two upstream sockets** per logical worker.
   Other CEX venues use their independently subscribed channels; Hyperliquid
   uses native L2/trades feed. Kraken keeps exact-decimal CRC32 reducer.
5. OKX SWAP still requires exact live REST contract unit verification;
   the server worker will not output SWAP books without it.
6. Strict read-only `GET /api/charts-market-gateway?venue=...&symbol=...`:
   validates exactly one supported venue and asset pair, does not accept arbitrary
   WebSocket URLs, API keys, exchange actions or unauthenticated orders.
   202 while connecting, 200 for an available snapshot, 400 invalid input,
   429 per-process capacity and 503 unavailable/disabled.
7. Pure gateway and browser projection fixtures registered in `test:charts-multivenue`.
8. Scalp can consume the gateway by the explicit **build-time QA flag**
   `VITE_VETO_MARKET_GATEWAY_CLIENT_ENABLED=true`. No automatic fallback to
   another provider if that gateway packet is invalid or unavailable.

## Explicit activation gates

The API returns `GATEWAY_NOT_ENABLED` unless **both** server env flags are true:
- `VETO_MARKET_GATEWAY_ENABLED=true`
- `VETO_MARKET_GATEWAY_PUBLIC_DISPLAY_APPROVED=true`

Only set the second flag after applicable venue **public display and data-rights**
assessment. No commercial or public rights are inferred from open WebSockets.
No new infrastructure or secrets are required for this *code-only pilot*.
No Render env vars have been changed. The Scalp client opt-in build flag
`VITE_VETO_MARKET_GATEWAY_CLIENT_ENABLED=true` is **off by default** and is
not enabled in production.

## Observable response

```
GET /api/charts-market-gateway?venue=kraken-spot&symbol=ETH

{
  "ok": true,
  "kind": "VETO_MARKET_GATEWAY_V1",
  "venue": "kraken-spot",
  "base": "ETH",
  "exchangeSymbol": "ETH/USD",
  "quote": "USD",
  "transport": "SERVER_WS",
  "status": "CONNECTING | LIVE | DEGRADED",
  "bookCurrent": false,
  "tradesCurrent": false,
  "revision": 0,
  "epoch": 0,
  "book": null,
  "trades": [],
  "authorizesTrade": false
}
```
*Sample illustrates schema and initial nulls, not a captured live packet.*

## Architecture limitations — do not misrepresent

- **Not yet a stand-alone cluster-wide gateway**: shared only inside one
  Node/Nitro process. Multiple Render replicas may open separate upstream
  sockets; no Redis/NATS/Postgres stream bus or persistent feed journal.
- Scalp has a **feature-gated 1.5s HTTP polling adapter**, but no hosted
  end-to-end verification has run. Default Scalp and Charts still use their
  prior provider connections. Charts, HELIX and VETO EYE are not switched.
- HTTP polling snapshot is not SSE or binary streaming. No claims about
  sub-millisecond latency, synchronized clocks, global exchange authority or
  historical L2 replay.
- Binance top-20 are partial snapshots, not full-depth diff-reconstructed L2.
  Bybit/OKX sequence continuity is not CRC32 certification.
- OKX deprecated the `checksum` of `books`, `books-l2-tbt` and
  `books50-l2-tbt` as of June 2026: its field is now fixed to zero.
  Do **not** add a fake OKX CRC gate; preserve seqId/prevSeqId checks.
- `exchangeClockOffsetMs` is a receive-vs-provider-timestamp difference,
  **not** proven network RTT or lead/lag advantage.
- Current registry only accepts BTC, ETH and SOL; multi-asset, non-crypto
  provider discovery requires a separate authenticated/catalog workflow.
- Existing Exchange Command, HELIX live trading, billing, auth, Supabase,
  VETO EYE and production deployment remain unchanged.

## Required before PR readiness

- [ ] Native Node: `npm run test:charts-multivenue`.
- [ ] `npm run typecheck` and `npm run typecheck:charts`.
- [ ] `npm run build` / Nitro SSR and route generation.
- [ ] Hosted Render Labs test on exact SHA for all eight venue modes,
      including feature-gated Scalp-to-API integration,
      venue-wise snapshots, trade tape, Kraken checksum, OKX metadata and
      Binance Futures two-socket routing.
- [ ] Simulate 429/451/region-disabled feeds, corrupted frames, sequence gaps,
      24-hour provider reconnect, idle expiry, and client 1Hz polling under load.
- [ ] Device QA on 320/360/375/390/430/600/700/820/1024/1440 and Fold 5.
- [ ] Licensing and public display approval for each enabled provider.
- [ ] Integration with #925/#926/#928 and parallel work; no unilateral merge.
- [ ] Later: cluster-wide bus, live fanout protocol, quotas, durable replay,
      trusted catalogue expansion and per-provider clock synchronization.

## Verified provider documents

- Binance USD-M WS split and stream routes:
  https://developers.binance.com/docs/derivatives/usds-margined-futures/websocket-market-streams/Connect
- Binance Spot: https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams
- OKX Changelog, port 8443 retirement Oct 31, 2026 and checksum deprecation:
  https://www.okx.com/docs-v5/log_en/
- Kraken checksum: https://docs.kraken.com/api/docs/guides/spot-ws-book-v2/
