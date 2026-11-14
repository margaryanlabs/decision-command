# VETO Charts V175 — QA acceptance and release handoff (2026-11-14)

**Status:** GitHub feature branch / PR #806, **DRAFT, NO DEPLOYMENT**.
Consumer Charts product only. Keep institutional Decision Command, production
Render/static domain, NowPayments and both Supabase projects unchanged.

## Exactly what this feature is

A customer with a separate **Charts Auth** session requests a fresh
Hyperliquid BTC or ETH native perpetual research readout on an *approved
Charts SSR QA host*. The server independently fetches and validates 1D+4H
closed candles; it re-evaluates Adaptive Trend and Confirmed Breakout and
optionally issues a **14-day, owner-specific HMAC-SHA256** downloadable anchor.

Anchor JSON cryptographically binds: owner pseudonym, issued time, exact
venue/instrument, 1D/4H independent acquisition clocks, closed reference
bar and price, source digest, strategy rules/result digest, each strategy
status and NO_TRADE/candidate reason, explicit no-trade/no-PnL flags.

Later the same owner imports this anchor and explicitly requests a
follow-up. The SSR server checks the signing secret, owner, expiration,
complete signed fields and future history before independently fetching
up to 200 native Hyperliquid 4h candles; price-only marks are published at
1,6,24 **subsequent closed 4h bars** if available. No user-supplied candle,
exchange URL, timestamp or reference price is honored. Any missing/
contradictory history is withheld.

**NOT included:** continuous job, write-ahead owner Decision Ledger,
owner-RLS storage, immutable exchange receipt, empirical edge validation,
net trading PnL, Paper link, broker orders, issuer identity independent of
the Charts server, an open third-party data license or backtest.

## Config — isolated QA SSR only

No keys or flags were created or installed by PR #806. If a release
manager approves a specifically isolated Charts SSR test host, use host
**server-only** environment variables:

- `VETO_CHARTS_V172_RESEARCH_READ_ENABLED=true`
- `VETO_CHARTS_V175_FOLLOWUP_ENABLED=true`
- `VETO_CHARTS_V175_ANCHOR_KEY_HEX=` 64 hex characters representing a
  randomly generated 32-byte secret (use local `node:crypto` randomBytes).
  Never paste the actual value into GitHub, ChatGPT, screenshots, Vite,
  `VITE_*`, client JS, Supabase, institutional auth or a public URL.
- Optional `VETO_CHARTS_V173_PROOF_KEY_HEX` remains **separate** from
  the V175 prospective anchor signing key.

Flags absent/false or key absent/invalid must fail closed. The current
production **static** Render service cannot serve these SSR routes. No
domain cutover is authorized.

## CI blocker and mandatory tests

GitHub Actions remains `startup_failure` / zero jobs even on `main` and
other Work branches. Check repo/organization workflow enablement, private
repo Action spending limits, runner availability and account policy.

Once a real Node 22 checkout and `npm ci --no-audit --no-fund` work:

```sh
node --experimental-strip-types --test \
  tests/veto-charts-v175-server-price-path.test.mjs \
  tests/veto-charts-v175-server-anchor.test.mjs \
  tests/veto-charts-v175-ssr-owner-contract.test.mjs
npm run typecheck:charts
npm run typecheck
npm run build
```

Do not call the feature build-verified until all complete. The local V8
source replays (12 pure path scenarios, 8 earlier signer scenarios, 9
latest mocked-signature checks, 6 integration-contract checks) **are
NOT a substitute** for real Node HMAC, full TS or SSR/network QA.

## Two-owner QA matrix, manual browser + request audit

1. On the isolated SSR host, sign in as **Charts Owner A**. Request V172
   BTC: verify no automatic orders, view WAIT/NO_TRADE/candidate status,
   download V175 JSON, confirm provenance is
   `CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED`, no user UUID in file.
2. Try no login, missing bearer, expired bearer and institutional-only
   bearer: server must refuse with no provider fetch or private data leak.
3. Sign in as **Owner B**, import A's JSON, click Verify. MUST reject
   owner binding. No source calls should precede HMAC verification.
4. Return to Owner A and submit a tampered reference price, last-close
   timestamp, venue, candidate status, reason, expiry or fake Paper PnL.
   MUST fail with `INVALID_OR_EXPIRED_ANCHOR`; do not silently repair.
5. With A's untampered and unexpired anchor: before the first subsequent
   4h candle closes, return **AWAITING**, with zero marks. After 1,6,24
   authentic closes, return PARTIAL/COMPLETE with only observed horizons,
   precise UTC close times, unchanged original status and reason.
6. Inject test-provider history with wrong symbol/interval, gap, duplicate,
   sparse candle, reordered rows, fake/negative prices and forming candle.
   Each MUST be refused or withheld, never price-interpolated.
7. Verify a Binance Spot/USDM anchor can never be minted or redeemed on
   Hyperliquid. Only exact native BTC/ETH perps work in V175.
8. Test mobile Fold, reduced-motion, keyboard focus, local file selection,
   page navigation, account switch mid-request and abort/timeout. There
   must be no glass overlay blocking graph pan/zoom or scroll.
9. Confirm provider data rights for commercial/redistributed use and
   localized disclosure/consent; ensure server endpoints have production-
   grade centralized limiter if approved beyond isolated QA.
10. Rotate signing key and confirm older anchors are invalid; communicate
    user impact before production rollout. Never claim anonymous server
    aliases are a durable trade or journal identity.

## Next stage

Genuine Decision Memory demands independently provisioned Charts-only
append-only tables, owner RLS A/B tests, a scheduled server-origin capture
process, independent market-data QA and exact Decision→Paper foreign keys.
Only these allow trustworthy cohort analysis, OOS/prospective forward
scorecards and attributable Paper execution statistics.

**No Supabase migrations, service changes, customer data mutation or
deployments occur as part of V175.**
