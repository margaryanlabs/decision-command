# VETO Charts V205 — source-isolated React E2E and exact-SHA receipts

Date: 2026-11-15. Isolated branch stacked on V204 Draft #842, exact parent `22b7b5267fe79aab8f7e8f2933a7132066fffee1`. **NO DEPLOY / NO PRODUCTION MERGE.**

## Root problem

V204 added an actual compiled React `/veto-charts/` browser test with pinned recorded BTC/4h candles and a deliberately unavailable indicative MID feed. However, its Playwright browser context only intercepted one Hyperliquid URL. Requests to any other API, CDN or trading service could still reach real external systems during that purportedly isolated test. A passing test therefore did **not prove full data-source isolation**.

## V205 implementation (test infrastructure only)

- New pure test-only `tests/helpers/veto-charts-v205-qa-network-policy.mjs` classifies every browser request: `LOCAL`, `FIXTURE_ONLY`, `FIXTURE_UNAVAILABLE`, or `BLOCK`.
- `LOCAL`: only GET/HEAD on the **exact** `http://127.0.0.1:4474` preview origin. Other ports, hosts, and local POST are blocked.
- `FIXTURE_ONLY`: only POST to exactly `https://api.hyperliquid.xyz/info`, with no path/query variation. Playwright fulfills all permitted calls from existing captured closed-candle fixtures, offline metadata, or a forced MID HTTP 503. Requests to unknown info operations also get a local 503.
- `FIXTURE_UNAVAILABLE`: exactly two known **optional** catalog requests that the real React Charts app starts on boot — GET `https://data-api.binance.vision/api/v3/exchangeInfo` (Spot) and GET `https://fapi.binance.com/fapi/v1/exchangeInfo` (USD-M), with no query parameters. Both are fulfilled locally with **HTTP 503**; this documents source unavailability rather than inventing verified listings. Their request counts are recorded and both must occur for the integrated QA to pass. Write methods, order routes, and lookalike hosts remain blocked.
- All other requests are actively aborted by Playwright. Attempts are logged as **hostname + method only**, without query parameters, credentials or payloads. A viewport with any such attempt fails the browser gate; prohibited network calls are never followed.
- Browser Service Workers are disabled so they cannot bypass route interception. All WebSocket connections are intercepted and closed; attempts are logged and make the QA fail.
- The browser must observe actual `candleSnapshot` and `allMids` fixture requests, otherwise it cannot assert it tested a real candle rendering and a real simulated MID outage.
- `git rev-parse HEAD` is recorded as the tested `sourceSha`; event `GITHUB_SHA` is separately recorded because GitHub PR merge refs may differ. A missing/invalid checkout SHA fails the test.
- On failure, JSON receipts include safe recorded request counts and up to 20 hostname/method blocked requests, plus a screenshot if available. Success receipts report zero blocked external requests.
- Updated `tests/veto-charts-v205-network-policy.test.mjs` (7 tests) is wired into `npm run test:charts-ux-staging`, which the existing V204 staged React build and release workflow run before Playwright.

## V205 catalog-regression correction (2026-11-16)

A source-to-test audit established that `fetchChartMarkets(...)` runs `fetchBinanceMarketListings("spot")` and `fetchBinanceMarketListings("usdm")` by default. The original V205 network gate classified these expected read-only requests as forbidden, counted them as external attempts and therefore would have **falsely failed the real React E2E on every startup**. The new fixture-unavailable policy routes exactly those two GETs to local HTTP 503 and asserts both were exercised, with **zero external egress**. Hyperliquid candle/MID fixtures remain unchanged.

Verified the pinned BTC/4h source: 241 reported bars; the final row closes **after** the 2026-11-03 02:02:30.801 UTC snapshot and must not enter the analysis. The prior completed candle ends 2026-11-02 23:59:59.999 UTC, matching the source freshness rule. This is a captured observation, not a synthetic live price.

The updated policy module and test file each matched their GitHub blob SHA in the local Node v22 environment. **5/5 native Node policy tests PASS**; the sixth source-integration assertion against the exact GitHub browser file **1/1 PASS**; the browser script passed V8 grammar validation. This is not a full React/Chromium E2E result.

## V205 expected market WebSocket correction (2026-11-16)

The complete React workspace mounts `VetoLiveMarketStrip` for a verified BTC/Hyperliquid market, with `enabled={!replay && !!verifiedMarket}`. `connectVetoLiveMarket` immediately opens the **exact** public `wss://api.hyperliquid.xyz/ws` trade/L2 connection, even before the user expands the market strip. The original V205 browser test blocked this expected connection, added it to `blockedExternal`, then incorrectly required `blockedExternal=[]`. It would therefore **falsely reject the functional application**.

- `classifyV205QaRequest(url, "WEBSOCKET", origin)` now returns `FIXTURE_UNAVAILABLE` **only** for `wss://api.hyperliquid.xyz/ws` with no query, different path or different host. The browser **immediately closes** this known connection locally and counts it in `fixtureCalls.marketStream`, rather than allowing any real market feed.
- Unknown WebSocket URLs, host lookalikes, alternate paths/queries, `ws:` downgrade and wrong methods stay **BLOCK** and count toward failing `blockedExternal`.
- The actual React browser test now demands `fixtureCalls.marketStream>0` and checks the market strip indicator is **not `LIVE`** when the stream was force-closed. It continues to require the recorded closed-candle source and the forced MID-outage path. No trading, signed API, account or credentials are involved.
- On exact GitHub network-policy blob `0e5d128e58c87ba658d9bbc058750c2ee88783a4`, local native Node v22 classification checks passed **23/23**, and `git hash-object` matched exactly. The updated network regression source now has **7 tests**; the full native 7-test suite on complete checkout remains to run.
- Separately, **real headless Chromium** using an isolated no-network WebSocket fixture confirmed **2/2** attempted sockets were intercepted and closed locally; neither reached `OPEN`. An initial synchronous Python Playwright fixture attempt timed out; a corrected async test succeeded. This is a transport fixture, **not** the full VETO Charts React E2E.

All known expected bootstrap requests — BTC closed-candle / `allMids` / Hyperliquid catalog, optional Binance catalog GETs and market strip public WebSocket — now have explicit local test outcomes. **Unknown destinations remain fail-closed.** Future source integrations must be evaluated separately rather than automatically whitelisted.

## Actual checks performed

1. Downloaded the exact GitHub V205 network-policy module into an isolated Node v22 workspace and confirmed `git hash-object` matched GitHub blob **`d00a3393e4c000ad761308b108016b186d1d6537`**.
2. Executed **4/4 native Node tests PASS** on URL classification, same-origin GET/HEAD restriction, lookalike hosts, query/path/method bypass, auth/exchange/payment/WebSocket destinations and invalid URLs.
3. Evaluated the fifth committed contract assertion against the **exact V204 browser test fetched from GitHub**: **1/1 PASS**. This check verifies the complete routing, Service Worker, WebSocket, request counters and SHA receipt wiring.
4. Browser script syntax validated by V8 on exact GitHub blob. The updated complete seven-test suite on a full private-repository checkout, Vite TypeScript/build and actual React E2E **have not run**. A separate, isolated Chromium WebSocket interception test did pass 2/2, without mounting the React application.
5. Prior V203 isolated CSS browser check was **6/6 PASS**; this is not proof of the V204/V205 real React end-to-end run.

## Release gate

The release manager must check out the exact latest V205 SHA with locked dependencies, install Chromium and run:

```sh
npm ci --no-audit --no-fund
npx playwright install --with-deps chromium
npm run qa:charts-v204-staging
npm run qa:charts:production
```

Both commands must exit zero on the exact audited checkout. Review six screenshot receipts across mobile/desktop widths and check `blockedExternalCount:0`, `fixtureCalls.candles > 0`, `fixtureCalls.mid > 0`, `fixtureCalls.binanceSpot > 0`, `fixtureCalls.binanceUsdm > 0`, and git `sourceSha`.

No auth/account, Paper Bot, live-money trading, exchange credential, payment, Supabase schema, HELIX, Render production or DNS changes were made. A successful isolated browser test is a **necessary but insufficient** step to production.

## Outstanding blocker / rollback

GitHub Actions repeatedly reports `startup_failure` with **0 jobs**; Vercel isolated probe is rate-limited. Neither is resolved by this test change. This PR remains a Draft; **NO-GO** for production.

Rollback only V205 policy + V204 E2E modifications, new contract and package-test reference, preserving V194–V204 UX work.
