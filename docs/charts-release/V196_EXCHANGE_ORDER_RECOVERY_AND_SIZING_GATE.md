# VETO Charts Exchange Command V196 · Recovery, identity and usable IOC test defaults
**Date:** 2026-11-15. **Scope:** isolated consumer Charts infrastructure. **Status:** DRAFT. LIVE OFF.

## Implemented in GitHub PR #829

1. **Provider identity during reconciliation:** historical `clientOrderId` alone is not sufficient (OKX explicitly permits reuse after terminal orders). For Binance/Bybit/OKX, when a provider order ID was ACKed and persisted, the reconciliation GET now supplies the native exchange order ID and verifies the original client order ID. Binance numeric provider IDs must be safe integers before storage.
2. **Conservative Bybit Unified Account:** signed wallet snapshot now scans **all** non-zero currencies, not just BTC/ETH/SOL and USDT; any borrowing, hedging, account initial/maintenance margin or derivative unrealized P&L causes fail-closed. UTA wallet balance minus locked is not assumed to be free if collateral obligations exist.
3. **Stale reconciliation conflict:** previously final terminal states in the ledger cannot be overwritten; the API now also returns the **persisted terminal record** when the venue returns an older observation, so browser UI does not mistakenly display a new unfilled/working status.
4. **Manually reviewed ~$20 test order:** quote endpoint fetches real exchange symbol metadata, quantizes BUY price up to valid tick, SELL price down, quantity down to venue lot step; validates 5–25 USDT and 30-bps VETO source policy, current venue min/max quantity and notional. If no valid suggestion exists, the UI refuses to invent a quantity; user must review manually. Any subsequent preview or submit fetches fresh market data and repeats all risk checks.
5. **Safe recovery of never-dispatched reservations:** V195 requires durable `RESERVED -> DISPATCHING` DB claim BEFORE any exchange POST. In V196, an isolated invoker RPC can mark a reservation older than 2 minutes as locally REJECTED **only while it is still strictly RESERVED** under a row lock. `DISPATCHING`, ACK and UNKNOWN are NEVER auto-declared unfilled. Manual and passive reconciliation can release abandoned pre-dispatch reservations.

## LABS2 database receipt

- Project: `zomtqhwbkzvgbaxfzxvs`, not the institution's Intelligence project.
- Pre-migration readback: **0** connected exchange accounts, **0** order intents, **0** legacy RESERVED rows.
- Applied `veto_charts_v196_expire_never_dispatched_orders` from `docs/charts-release/sql-proposals/V196_EXPIRE_UNSENT_RESERVATIONS.sql`, Supabase returned `success:true`.
- Post-readback: `vc_live_expire_unclaimed_reservation` is `SECURITY INVOKER`, callable by service role only; `anon` and `authenticated` EXECUTE false. Fake nonexistent order returned `ORDER_NOT_FOUND`. No real/virtual trade has been placed through this operation.
- Security advisors unchanged: 3 anonymous privileged routine warnings, 10 authenticated privileged routine warnings, password breach protection warning, 21 RLS/no-policy INFO. These old warnings remain separate release blockers for the broader Charts deployment.
- Post-migration counts: accounts 0, orders 0, rate-limit records 0.

## Direct code verification performed

- 10/10 **pure pricing/lot-size runtime scenarios** passed by evaluating the source-controlled quantity module and exact decimal rule evaluator: BTC $100k, SOL fractional lots, Bybit/OKX steps, BUY ceiling, SELL floor, stale metadata, invalid min notional, over-budget lots, and price deviation denial.
- 20/20 **source contract checks** passed across routes, exchange adapters, SQL, UI, recovery, risk and registered tests.
- Node test files `tests/veto-charts-order-suggestion.test.mjs` and `tests/veto-charts-v196-recovery.test.mjs` added to `npm run test:charts-live-spot`.
- This does **not** certify the complete repository. **TypeScript typecheck, full Node tests, Vite/Nitro production build, browser QA and real testnet API requests have not run successfully.**

## Read-only Render service audit

Connected accounts: Primary and Labssss. `Labssss` has 24 services, including:
- `veto-charts-live` (SSR Node Web Service, **old V134 release branch**, auto deploy OFF)
- `veto-charts-v183-unified-qa` (SSR Node QA, old integration branch, auto deploy OFF)
- Other independent QA services in older branches.

**No Render service currently points to the V196 Exchange branch.** No service settings, branch assignment, DNS, build plan, secrets, cron or production deployment have been modified. Protect concurrent work; do not repoint V183 or V134 as a shortcut to merge.

## Remaining blockers for real-money launch

- Account-scoped **live** authorization tied to independently verifiable bot Decision/Risk receipts; source `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` and browser LIVE restriction remain.
- Static and runtime SSR build plus live-secrets setup on a dedicated isolated QA environment, distinct from the public domain.
- Exchange three-venue real sandbox credential and order ACK/partial-fill/timeout E2E, private fills streams, accounting and portfolio reconciliation, cancellation / incident control.
- Stable dedicated outgoing IP and exchange account-level IP allowlists; no live money signer on a nonexclusive shared Render egress.
- Independent code/DB security review and two actual Charts user A/B tests.

Official references:
- OKX order lookup by immutable `ordId`, non-historical uniqueness of `clOrdId`: https://app.okx.com/docs-v5/en/
- Binance GET order with both `orderId` and `origClientOrderId`, timeout UNKNOWN: https://developers.binance.com/en/docs/products/spot/rest-api
- Bybit Unified wallet and borrowing caveats: https://bybit-exchange.github.io/docs/v5/account/wallet-balance

**Release decision: NO-GO for live funds until all above checks are independently evidenced.**
