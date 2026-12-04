# VETO Charts Exchange Command V198 · conservative provider ACK + offline adapter fixtures

**Date:** 2026-11-15 · **Owner:** Exchange Infrastructure · **Status:** DRAFT, no real-money execution.

## What changed
- New pure response classifier `src/domain/veto-charts-spot-order-create-outcome.ts`: Bybit `retCode=0` and OKX `code="0"/sCode="0"` are only *ACK candidates* (still require exact client ID and nonempty valid native provider ID). Only narrow documented deterministic parameter/permission/balance rejections become `REJECTED`.
- Unknown Bybit error codes, timeout `10000`, rate-limiter `10006`, internal error `10016`, duplicate `110072`, OKX `50004`, missing sCode, unlisted per-order errors and unexpected provider ACK payloads become **`UNKNOWN`**, never a confirmed zero fill. DO NOT RETRY the POST: reconcile the same client ID, first by known exchange ID if available.
- Venue connector now requires nonempty native order ID and matching client order link even if top-level API code claims success. A missing/wrong provider ID is not treated as successful acceptance.
- OKX order POST adds a strict **`expTime`** request header (2,000 ms from client-side signing) per official OKX HTTP trading API; this expires stale requests at the exchange and does not change HMAC payload signing. An expired or unknown response still requires safe reconciliation.
- `tests/veto-charts-venue-ack-errors.test.mjs`: isolated pure error/ACK test matrix.
- `tests/veto-charts-venue-mocked-http.test.mjs`: TypeScript-transpiled **real adapter source** exercised with a sealed mocked fetch; checks signed Binance query, Bybit POST, OKX cash/demo IOC and expiry header, ambiguous provider codes, incomplete ACK IDs, Bybit realtime→history partial fill and OKX immutable ordId reconciliation. All network calls remain mocked; no real credentials used.
- Both tests registered in mandatory `npm run test:charts-live-spot`.
- Repaired pre-existing `tests/veto-charts-live-spot.test.mjs` assertion that still expected old `submitSpotIocLimit(intent,credentials)`, now requiring revalidated `checkedCredentials`.

## Verification evidence
- 27/27 directly executed pure Bybit/OKX ACK-response scenarios passed using live GitHub source in an isolated V8 evaluator.
- Original source-controlled tests executed with a *separate in-memory harness* rather than Node's standard runner: 21/21 from spot gates/IOC/suggestions/ACK groups, 20/20 from dispatch/recovery/incident groups, and 11/11 legacy policy/contracts. The SVG-file test was omitted in that harness because those assets were not loaded there. Thus **52/52 evaluated test cases passed, 1 asset test skipped**.
- These limited harness checks include pure domain computations and source assertions, **not a full npm run**, and do not execute the newly added HTTP integration test under the real Node/TypeScript module loader.
- The actual new mocked HTTP tests are checked into GitHub but must be run by Node after package installation. Do NOT claim full green status on the basis of source-level and custom harness checks.
- The isolated free Render QA service `veto-charts-v196-exchange-qa-isolated` exists with auto-deploy disabled and trading flags FALSE; its initial build was canceled **before npm started** due Labssss workspace build-pipeline minute quota exhaustion.
- Vercel preview remains blocked by build-rate-limit; GitHub Actions remains startup_failure. No app SSR/TypeScript build, two-account isolation, mobile-browser QA or 3-venue testnet order lifecycle has completed.

## External API evidence reviewed
- Binance Spot REST docs: 5xx and -1007 can mean *execution status unknown*, not a confirmed failure:
  https://developers.binance.com/en/docs/products/spot/rest-api
- Bybit v5 error codes (10000 timeout; 10006 rate-limit; 110072 duplicate link):
  https://bybit-exchange.github.io/docs/v5/error
- OKX FAQ: 50004 is indeterminate and order must be checked:
  https://www.okx.com/en-eu/help/api-faq
- OKX expiration header `expTime` supported on Place Order:
  https://www.okx.com/docs-v5/en/

## Remaining no-go gates
- The draft `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` remains; user-browser LIVE key enrollment and order submission prohibited.
- Need a successfully built isolated SSR QA server, testnet keys configured via verified UI (never chat), actual Binance/Bybit/OKX signed order E2E, private fills/positions/fee reconciliation and safe clock skew.
- Need independent bot-side immutable Decision ID and Risk Firewall authorization, region-compliant credentials and static allowlistable outgoing IP for eventual LIVE gateway.
- Emergency kill-switch operator response must be independently tested with two authenticated owners, and incident resolution procedures audited before switching any real money on.
- No DB migrations in this V198 iteration; V193–V197 LABS2 tables/functions remain unchanged and no main-domain deploy occurred.

**Production status: NO-GO for real funds.**
