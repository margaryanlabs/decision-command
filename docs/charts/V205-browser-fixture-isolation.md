# VETO Charts V205 — source-isolated React E2E and exact-SHA receipts

Date: 2026-11-15. Isolated branch stacked on V204 Draft #842, exact parent `22b7b5267fe79aab8f7e8f2933a7132066fffee1`. **NO DEPLOY / NO PRODUCTION MERGE.**

## Root problem

V204 added an actual compiled React `/veto-charts/` browser test with pinned recorded BTC/4h candles and a deliberately unavailable indicative MID feed. However, its Playwright browser context only intercepted one Hyperliquid URL. Requests to any other API, CDN or trading service could still reach real external systems during that purportedly isolated test. A passing test therefore did **not prove full data-source isolation**.

## V205 implementation (test infrastructure only)

- New pure test-only `tests/helpers/veto-charts-v205-qa-network-policy.mjs` classifies every browser request: `LOCAL`, `FIXTURE_ONLY`, or `BLOCK`.
- `LOCAL`: only GET/HEAD on the **exact** `http://127.0.0.1:4474` preview origin. Other ports, hosts, and local POST are blocked.
- `FIXTURE_ONLY`: only POST to exactly `https://api.hyperliquid.xyz/info`, with no path/query variation. Playwright fulfills all permitted calls from existing captured closed-candle fixtures, offline metadata, or a forced MID HTTP 503. Requests to unknown info operations also get a local 503.
- All other requests are actively aborted by Playwright. Attempts are logged as **hostname + method only**, without query parameters, credentials or payloads. A viewport with any such attempt fails the browser gate; prohibited network calls are never followed.
- Browser Service Workers are disabled so they cannot bypass route interception. All WebSocket connections are intercepted and closed; attempts are logged and make the QA fail.
- The browser must observe actual `candleSnapshot` and `allMids` fixture requests, otherwise it cannot assert it tested a real candle rendering and a real simulated MID outage.
- `git rev-parse HEAD` is recorded as the tested `sourceSha`; event `GITHUB_SHA` is separately recorded because GitHub PR merge refs may differ. A missing/invalid checkout SHA fails the test.
- On failure, JSON receipts include safe recorded request counts and up to 20 hostname/method blocked requests, plus a screenshot if available. Success receipts report zero blocked external requests.
- New `tests/veto-charts-v205-network-policy.test.mjs` (5 tests) is wired into `npm run test:charts-ux-staging`, which the existing V204 staged React build and release workflow run before Playwright.

## Actual checks performed

1. Downloaded the exact GitHub V205 network-policy module into an isolated Node v22 workspace and confirmed `git hash-object` matched GitHub blob **`d00a3393e4c000ad761308b108016b186d1d6537`**.
2. Executed **4/4 native Node tests PASS** on URL classification, same-origin GET/HEAD restriction, lookalike hosts, query/path/method bypass, auth/exchange/payment/WebSocket destinations and invalid URLs.
3. Evaluated the fifth committed contract assertion against the **exact V204 browser test fetched from GitHub**: **1/1 PASS**. This check verifies the complete routing, Service Worker, WebSocket, request counters and SHA receipt wiring.
4. Browser script syntax validated by V8 on exact GitHub blob. The new complete five-test repo suite, Vite TypeScript/build, actual React E2E, and a full Chromium run on the V205 code **have not run**.
5. Prior V203 isolated CSS browser check was **6/6 PASS**; this is not proof of the V204/V205 real React end-to-end run.

## Release gate

The release manager must check out the exact latest V205 SHA with locked dependencies, install Chromium and run:

```sh
npm ci --no-audit --no-fund
npx playwright install --with-deps chromium
npm run qa:charts-v204-staging
npm run qa:charts:production
```

Both commands must exit zero on the exact audited checkout. Review six screenshot receipts across mobile/desktop widths and check `blockedExternalCount:0`, `fixtureCalls.candles > 0`, `fixtureCalls.mid > 0`, and git `sourceSha`.

No auth/account, Paper Bot, live-money trading, exchange credential, payment, Supabase schema, HELIX, Render production or DNS changes were made. A successful isolated browser test is a **necessary but insufficient** step to production.

## Outstanding blocker / rollback

GitHub Actions repeatedly reports `startup_failure` with **0 jobs**; Vercel isolated probe is rate-limited. Neither is resolved by this test change. This PR remains a Draft; **NO-GO** for production.

Rollback only V205 policy + V204 E2E modifications, new contract and package-test reference, preserving V194–V204 UX work.
