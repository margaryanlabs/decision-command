# VETO Charts V56 · Decision Evidence Chain

Preview-only, 2026-11-07. Stacked on Draft V55 #731.
No account action, no order placement, no simulated fills.

## Changes
- Fourth **Context** tab inside the existing collapsed V54/V55 LIVE strip.
  No new network socket, overlay, modal or full-screen redesign.
- Combine three *clearly independent claims*:
  1. Verified closed-candle research, including the scenario-derived next
     condition, from the existing trusted `VetoNowSnapshot`.
  2. Recent Hyperliquid *executed* flow and resting L2 observations from the
     already mounted V55 Pulse.
  3. OPTIONAL public VETO processing pipeline receipt via same-origin,
     public HTTP GET `/api/veto-public-pipeline-health?symbol=...`.
- The pipeline health receipt is NOT the VETO Decision Engine state, does not
  validate Hyperliquid prices or authorize trading and may represent a
  different upstream venue. `authorizesTrade:false` is mandatory.
- Strictly validate source kind, symbol, all four pipeline stages,
  request receipt times and non-authorizing flags. Treat unavailable,
  malformed, cross-symbol, future, stale and partial results as non-current.
- Only a verified selected Hyperliquid perpetual in the published VETO public
  instrument allowlist can display combined context. No spot-to-perp mapping,
  and no Replay/current bridging.
- Only request the public read model while the **Context tab is open**.
  Stop on unmount, abort on symbol/replay changes, no credential transfer,
  no local storage, no customer data, no retries storms.
- Static Render review does not implement TanStack API routes. It must show
  **public source unavailable** rather than fabricate a production Decision
  Engine response. Browser tests mock this read-only endpoint explicitly.
- Existing Ask VETO action explains the candle chart, NOT an LLM interpretation
  of live order flow; label reflects the narrower capability.

## Tests
`npm run test:charts-chain-v56`: provenance validation,
staleness, mixed sources, instrument isolation, replay gates, read-only policy.

`npm run test:charts-chain-browser-v56`: real React+WebSocket+React Query
Chromium at 390 and 1440 px; only the public pipeline response is recorded,
not used in the public site. A 3/3 summary is not a trade recommendation.

### Release status
Draft and review-only. Production requires connecting and verifying a
real same-origin public backend, sustained live source reliability, mobile
physical-device testing and independent results calibration.
