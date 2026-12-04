# HELIX V248 — Public Showcase & Market Recovery Release Gate

Date: 2026-11-23. Base: production Charts `b0acc64a78327553c1226aacc13e6e95574c5c24`. PR #948.

## Screenshots and user-approved scope
- Explore research hero: preserve 674,802,060 as *dated historical snapshot from 10 October 2026*. Eliminate discouraging engineering wording from the main sales presentation; keep source/ClickHouse verification context behind an accessible "Data provenance" disclosure. Do not claim this metric is live or financial performance.
- Four actual HELIX research archive cards and the five-stage decision flow stay; improve typography, card finish and readable mobile density.
- Introduce extremely restrained orbital/mesh decorative animation with real CSS motion reduction; no fabricated market data or profit visuals.
- Membership marketing explains the product, while server identity access checks still determine actual entitlements.
- Markets: open readable, premium multi-venue explorer and remove constant warning banners; source authority/contract semantics remain available in collapsed details. The error UI now offers a genuine retry and explicit alternate-venue buttons, never a fake fallback.

## Production root cause and remediation
- At time of investigation, `GET /api/helix-market-universe?venue=binance&segment=spot&q=BTC&offset=0&limit=60` returned HTTP 503 on the live Render LABS service. The exact same server route for Bybit/OKX Spot and BTC returned live venue-bound rows. This was independent of client filter/search syntax.
- `src/lib/veto-helix-market-universe.server.ts` now checks the official Binance Spot public market gateway `https://data-api.binance.vision/api/v3/exchangeInfo` first, and retries Binance's standard Spot `https://api.binance.com/api/v3/exchangeInfo` if unavailable/invalid.
- Both sources are **Binance Spot** only and must pass schema checks. USDⓈ-M and COIN-M, Bybit, and OKX preserve their original official endpoints. No third-party/cross-venue catalogue data is ever labelled as Binance.
- No private exchange credentials are used. Account permissions, strategy release, Risk Firewall and server-side order gates are completely unaffected.
- Append failures no longer erase already verified rows. User can visibly retry or choose a labelled different venue; nothing swaps behind their back.

## Acceptance checks
- [ ] `npm run test:helix`, including V248 new positive-copy, provenance, account boundaries, same-venue recovery and no fabricated orders.
- [ ] `npm run typecheck:charts` and `npm run typecheck` (with generated router tree).
- [ ] Vite client+server build on the exact QA SHA.
- [ ] Chromium mobile 320/344/360/375/390/430; Fold 733/768; desktop 1440; Discover and Paper preserved; all GET/HEAD only.
- [ ] Actual runtime `/api/helix-market-universe` Binance Spot BTCUSDT returns HTTP 200 and correct `venue=binance` `liveExecutionAuthorized=false`.
- [ ] Test injected HTTP 503: retry and explicit alternative venue buttons, no false successful data.
- [ ] Confirm real Render LABS production build gate `npm run qa:charts-v134-candidate` and operator signoff before deploy.
- [ ] Post-deploy read-only smoke on Discover and Markets and Render service status.

## Explicit limits
Do not change Supabase, pricing, payment acceptance, auth, live trading authorization, private keys, exchange order APIs or production host settings. Historical input metric provenance remains dated. No real order or payment is part of QA.
