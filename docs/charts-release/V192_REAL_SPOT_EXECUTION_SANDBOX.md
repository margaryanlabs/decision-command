# VETO Charts V192 — Exchange Execution Sandbox (DRAFT / NOT LIVE)

## What has been implemented in this branch

- SSR route `/api/charts-live` with consumer Charts-only bearer verification and same-origin write guard.
- Exchange-native HMAC signing (Binance, Bybit, OKX), spot price snapshot, IOC limit order and order-by-client-ID status queries.
- Owner-scoped encrypted key vault (AES-256-GCM) in separate LABS2 Charts Supabase; no keys returned to UI.
- Atomic reservation SQL proposal with owner lock, unique order ID and hard server-side $25/order, $100/day caps.
- Premium Exchange Command catalog and testnet sandbox are present in the verified owner account tab `/account?view=exchange`. No separate UI flag is needed; the **server** remains fail-closed without the reviewed schema, Charts-only vault and `VETO_CHARTS_EXCHANGE_TESTNET_ENABLED=true`.
- Separate `preview`, `submit`, `reconcile` and `pause` operations. ACK != fill. Timeout != failure: reconcile, never blindly resend.

## IMPORTANT: NOT production-ready / NOT automatic live-money trading

Do not deploy or enable live trading until every gate below has passed. This source implements an
exchange execution foundation, not a finished, autonomously validated real-money trading bot.

Unimplemented/uncertified by design:
- Paper Bot signal-to-exchange translation. Existing Paper fills are NOT live trade authority.
  A server recomputation of the latest closed-candle strategy, Risk Firewall, owner opt-in,
  forward decision and position checks must be added before any autonomous live mode.
- Native exchange instrument precision/minNotional/lot/tick rules, account balance verification,
  protective order handling, post-only/slippage quality, and order-history reconciliation fallbacks.
- Daily loss, max open positions, account equity drawdown and strategy-level risk budgets.
- Exchange private WebSocket fill updates, scheduled reconciliation and operator alerting.
- Key permissions certification (no withdrawal/transfer scopes, IP allowlist), rotation and MFA.
- Genuine Charts Auth two-user isolation and integration QA, regulatory/legal and ToS reviews.
- Futures/perps/leverage, liquidation management and cross-exchange portfolio margin controls.
- SQL migrations are NOT applied. No API keys have been installed. No live order was placed.

## Infrastructure prerequisites

All server-only secrets MUST be configured on the isolated **Charts Nitro SSR Render** service,
never in a `VITE_` variable; never use institutional Supabase keys:

```text
VETO_CHARTS_SUPABASE_URL=https://zomtqhwbkzvgbaxfzxvs.supabase.co
VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY=<Charts public publishable key>
VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY=<Charts-only service role>
VETO_CHARTS_PRODUCT_SITE=true
VETO_CHARTS_EXCHANGE_VAULT_KEY_B64=<32 random bytes encoded as standard base64>
VETO_CHARTS_EXCHANGE_TESTNET_ENABLED=true
VETO_CHARTS_REAL_TRADING_ENABLED=false
VETO_CHARTS_REAL_TRADING_RELEASE_APPROVED=false
```

Generate vault key on secure operator machine: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
Never place its output in GitHub, browser, or the chat. Back up securely; losing it makes stored
credentials unrecoverable. Rotating this single key needs a planned re-encryption/rotation procedure.

Apply `docs/charts-release/sql-proposals/V192_REAL_SPOT_VAULT_AND_LEDGER_REVIEW_ONLY.sql`
**only** after the Charts LABS2 Supabase security review and owner A/B tests. This file is deliberately
a reviewed-only proposal, not an automatic migration. Verify RLS, grants, advisor results,
and that production/institutional projects were not touched.

## Exchange developer test environments

| Venue | Test environment | Supported initial order |
| --- | --- | --- |
| Binance | `testnet.binance.vision` | Spot LIMIT IOC |
| Bybit | `api-testnet.bybit.com` | Spot LIMIT IOC |
| OKX | `www.okx.com` with `x-simulated-trading: 1` | Spot LIMIT IOC |

Supported symbol allowlist: `BTCUSDT`, `ETHUSDT`, `SOLUSDT`. Key and secret must match the
chosen **test environment**, and Bybit currently expects an account supporting UNIFIED wallet queries.
OKX requires API passphrase. Exchange-specific account availability, regions and permissions vary.

## API contract

Every request must include `Authorization: Bearer <consumer Charts access token>`.

- `GET /api/charts-live`: list owned metadata only (no secrets).
- `POST {action:"connect",venue:"binance"|"bybit"|"okx",mode:"testnet",credentials:{apiKey,apiSecret,passphrase?}}`
- `POST {action:"preview",accountId,intent}`: public quote and risk admission, no order.
- `POST {action:"submit",accountId,intent}`: durable reservation then one signed IOC submit.
- `POST {action:"reconcile",accountId,clientOrderId}`: provider lookup, no new order.
- `POST {action:"quote",accountId,symbol}`: server-fetched public testnet bid/ask, not an order.\n- `POST {action:"revoke",accountId}`: erase stored credential, preserve audit history; cannot revoke provider key for user.\n- `POST {action:"pause",accountId}`: blocks new exchange orders; does not liquidate positions or cancel existing orders.

An `intent` has exactly `venue,mode,symbol,side,quantity,limitPrice,clientOrderId,decisionId`.
The TESTNET UI generates a manual test decision UUID. **This is NOT strategy evidence.**
For live automation the server must independently issue decision IDs from verified current strategy evidence.
Network submission uncertainty returns `SUBMISSION_UNKNOWN_RECONCILE_FIRST`.
Never retry such orders automatically. Testnet balances are not real-money balances.

## Verification sequence

1. `npm run test:charts-live-spot`
2. `npm run typecheck`, then existing V191 regression / production builds.
3. Two distinct Charts Auth users connect different testnet accounts. Confirm A cannot read/operate B.
4. For each venue, confirm valid login, invalid key, stale quote, bad decimals,
   min/max notional, signed ACK, partial fill, cancelled IOC, error/timeout and reconcile.
5. Restart server during/after uncertain submit. Ensure no second order for the same client ID.
6. Pause account and verify even direct API POST cannot place a new order.
7. Inspect database grants and secrets exposure in deployment, source maps and logs.
8. Test real trading only in a separately approved, highly limited pilot after full
   independent execution audit. Never flip both live flags based solely on this branch.

## Separation from existing modules

- Do not use the institutional `veto-exchange-vault` for Charts. It is intentionally read-only
  and belongs to a different Supabase boundary.
- Existing `veto-chart-paper-worker` remains paper-only.
- Existing `/veto-charts/`, standalone account, V155/V191 research work, and V109 production
  domain/DNS remain unchanged. This branch must be integrated deliberately with parallel changes.

**V192 additional live safety interlock (2026-11-15):** `VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false` is hard-coded in source; enabling both server flags cannot send real-money orders. An independent audited release must change this only after all prerequisites are implemented. Current sandbox can exercise only TESTNET.

## V193 interface / actual security observations

- 10 exchange tiles: Binance, Bybit and OKX are marked `TESTNET` (only when backend is configured); Hyperliquid, Kraken, Coinbase, KuCoin, Gate.io, Bitget, MEXC are visibly `PLANNED`. Nine local brand logos + one neutral MEXC initial mark.
- Verified official testnet onboarding links added to each supported connector modal.
- Private persistent action throttles and emergency pause / revoke bypass; credential rotation is blocked if account has unresolved orders.
- **Charts LABS2 examined 2026-11-15**: project ACTIVE_HEALTHY, zero `public.vc_live_%` tables present. This implementation is **NOT EXECUTABLE** on current database. See `docs/charts-release/V193_EXCHANGE_COMMAND_SECURITY_GATE.md` for Supabase advisor findings and exact QA prerequisites.
- Public launch can show the directory as a preview. Do not claim connected exchanges, verified autotrading or live-money readiness before database installation and 3-venue testnet QA.
